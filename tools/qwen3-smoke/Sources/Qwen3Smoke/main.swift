import Foundation
import Metal
import MLX
import MLXNN
import MLXRandom

setbuf(stdout, nil)
setbuf(stderr, nil)

func makeQuantizedWeight(outDim: Int, inDim: Int, groupSize: Int = 64, bits: Int = 4) -> (MLXArray, MLXArray, MLXArray) {
    let raw = (MLXRandom.normal([outDim, inDim]) * Float(0.02)).asType(.bfloat16)
    let (qw, s, bOpt) = MLX.quantized(raw, groupSize: groupSize, bits: bits, mode: .affine)
    let b = bOpt!
    eval(qw, s, b)
    return (qw, s, b)
}

func runSmoke(on device: Device, label: String) throws {
    print("=== Running Qwen3-TTS MLX smoke test on \(label) ===")
    try withError {
        try Device.withDefaultDevice(device) {
            if device.deviceType == .gpu {
                Memory.cacheLimit = 20 * 1024 * 1024
            }

            // 1. Minimal Talker config matching v2-Slim.qvoice quantization schema (4-bit affine g64, BF16 scales/biases)
            var cfg = Qwen3TTSConfig(
                hidden_size: 128,
                num_hidden_layers: 2,
                vocab_size: 3072,
                text_vocab_size: 256,
                text_hidden_size: 128,
                num_attention_heads: 2,
                num_key_value_heads: 2,
                head_dim: 64,
                intermediate_size: 256,
                rms_norm_eps: 1e-6,
                max_position_embeddings: 512,
                rope_theta: 1000000.0,
                tts_bos_token_id: 1,
                tts_eos_token_id: 2,
                tts_pad_token_id: 3,
                codec_bos_id: 2149,
                codec_eos_token_id: 2150,
                codec_pad_id: 2148,
                codec_nothink_id: 2155,
                codec_think_bos_id: 2156,
                codec_think_eos_id: 2157,
                spk_id: [:],
                code_predictor_config: CodePredictorConfigJSON(
                    hidden_size: 128,
                    num_hidden_layers: 2,
                    num_attention_heads: 2,
                    num_key_value_heads: 2,
                    head_dim: 64,
                    intermediate_size: 256,
                    rms_norm_eps: 1e-6,
                    max_position_embeddings: 512,
                    rope_theta: 1000000.0,
                    vocab_size: 2048,
                    num_code_groups: 16
                ),
                mrope_section: [8, 10, 10]
            )
            cfg.quantization = QuantizationConfig(group_size: 64, bits: 4, mode: "affine")
            cfg.quantization_config = cfg.quantization

            var w: [String: MLXArray] = [:]
            func putQ(_ key: String, _ outDim: Int, _ inDim: Int, bias: Bool = false) {
                let (qw, s, b) = makeQuantizedWeight(outDim: outDim, inDim: inDim)
                w["\(key).weight"] = qw
                w["\(key).scales"] = s
                w["\(key).biases"] = b
                if bias {
                    w["\(key).bias"] = MLXArray.zeros([outDim], dtype: .bfloat16)
                }
            }

            // Quantized text_embedding (exact v2-Slim format!)
            putQ("talker.model.text_embedding", 256, 128)
            putQ("talker.text_projection.linear_fc1", 128, 128, bias: true)
            putQ("talker.text_projection.linear_fc2", 128, 128, bias: true)
            w["talker.model.codec_embedding.weight"] = (MLXRandom.normal([3072, 128]) * Float(0.02)).asType(.bfloat16)
            putQ("talker.codec_head", 3072, 128)
            w["talker.model.norm.weight"] = MLXArray.ones([128], dtype: .bfloat16)

            for i in 0..<2 {
                let p = "talker.model.layers.\(i)"
                w["\(p).input_layernorm.weight"] = MLXArray.ones([128], dtype: .bfloat16)
                w["\(p).post_attention_layernorm.weight"] = MLXArray.ones([128], dtype: .bfloat16)
                w["\(p).self_attn.q_norm.weight"] = MLXArray.ones([64], dtype: .bfloat16)
                w["\(p).self_attn.k_norm.weight"] = MLXArray.ones([64], dtype: .bfloat16)
                putQ("\(p).self_attn.q_proj", 128, 128)
                putQ("\(p).self_attn.k_proj", 128, 128)
                putQ("\(p).self_attn.v_proj", 128, 128)
                putQ("\(p).self_attn.o_proj", 128, 128)
                putQ("\(p).mlp.gate_proj", 256, 128)
                putQ("\(p).mlp.up_proj", 256, 128)
                putQ("\(p).mlp.down_proj", 128, 256)
            }

            w["talker.code_predictor.model.norm.weight"] = MLXArray.ones([128], dtype: .bfloat16)
            for i in 0..<15 {
                w["talker.code_predictor.model.codec_embedding.\(i).weight"] = (MLXRandom.normal([2048, 128]) * Float(0.02)).asType(.bfloat16)
                putQ("talker.code_predictor.lm_head.\(i)", 2048, 128)
            }
            for i in 0..<2 {
                let p = "talker.code_predictor.model.layers.\(i)"
                w["\(p).input_layernorm.weight"] = MLXArray.ones([128], dtype: .bfloat16)
                w["\(p).post_attention_layernorm.weight"] = MLXArray.ones([128], dtype: .bfloat16)
                w["\(p).self_attn.q_norm.weight"] = MLXArray.ones([64], dtype: .bfloat16)
                w["\(p).self_attn.k_norm.weight"] = MLXArray.ones([64], dtype: .bfloat16)
                putQ("\(p).self_attn.q_proj", 128, 128)
                putQ("\(p).self_attn.k_proj", 128, 128)
                putQ("\(p).self_attn.v_proj", 128, 128)
                putQ("\(p).self_attn.o_proj", 128, 128)
                putQ("\(p).mlp.gate_proj", 256, 128)
                putQ("\(p).mlp.up_proj", 256, 128)
                putQ("\(p).mlp.down_proj", 128, 256)
            }

            let talker = Qwen3Talker(config: cfg)
            try talker.load(weights: w)
            eval(talker.parameters())
            guard talker.text_embedding is PreQuantizedEmbedding else {
                fatalError("Expected PreQuantizedEmbedding for quantized text_embedding!")
            }
            print("  [OK] Qwen3Talker loaded (PreQuantizedEmbedding + 4-bit BF16 scales)")

            // 2. Build miniature AudioDecoder with mixed BF16 3D weights & F32 1D biases (exact v2-Slim format!)
            var decCfg = Qwen3TTSTokenizerDecoderConfig()
            decCfg.attention_bias = false
            decCfg.latent_dim = 64
            decCfg.codebook_dim = 64
            decCfg.codebook_size = 2048
            decCfg.decoder_dim = 64
            decCfg.hidden_size = 32
            decCfg.intermediate_size = 64
            decCfg.head_dim = 16
            decCfg.num_attention_heads = 2
            decCfg.num_hidden_layers = 1
            decCfg.num_key_value_heads = 2
            decCfg.num_quantizers = 16
            decCfg.num_semantic_quantizers = 1
            decCfg.upsample_rates = [2, 2]
            decCfg.upsampling_ratios = [2]

            let rawDecoder = Qwen3TTSSpeechTokenizerDecoder(config: decCfg)
            // Mirror v2-Slim.qvoice mixed dtypes (3D/2D BF16, 1D F32), then test AudioDecoder.sanitize + uniform BF16 cast
            let sampleSanitized = AudioDecoder.sanitize(weights: [
                "decoder.decoder.0.conv.weight": MLXArray.zeros([64, 64, 7], dtype: .bfloat16),
                "decoder.decoder.0.conv.bias": MLXArray.zeros([64], dtype: .float32),
                "decoder.quantizer.rvq_first.vq.layers.0._codebook.cluster_usage": MLXArray.ones([2048], dtype: .float32),
                "decoder.quantizer.rvq_first.vq.layers.0._codebook.embedding_sum": MLXArray.ones([2048, 32], dtype: .bfloat16)
            ])
            guard sampleSanitized["decoder.0.conv.bias"]?.dtype == .bfloat16,
                  sampleSanitized["quantizer.rvqFirst.vq.layers.0.codebook.embed.weight"]?.dtype == .bfloat16 else {
                fatalError("AudioDecoder.sanitize did not normalize all decoder tensors to BF16!")
            }

            let flatParams = rawDecoder.parameters().flattened()
            var bf16Weights: [String: MLXArray] = [:]
            for (k, v) in flatParams {
                bf16Weights[k] = (v.dtype == .float32) ? v.asType(.bfloat16) : v
            }
            try rawDecoder.update(parameters: ModuleParameters.unflattened(bf16Weights), verify: .none)
            eval(rawDecoder.parameters())
            print("  [OK] SpeechTokenizerDecoder sanitized to uniform BF16 (\(bf16Weights.count) tensors)")

            // 3. Run Talker generateCodes (exact non-streaming + Chinese language lock + full 16-codebook ICL path!)
            let tokenizer = Qwen3Tokenizer() // falls back to UTF-8 byte IDs (< 256)
            let spkEmbed = MLXArray([Float](repeating: 0.01, count: 128)).asType(.bfloat16)
            let synthRefCodes: [[Int32]] = (0..<8).map { frame in
                (0..<16).map { g in Int32((frame * 17 + g * 13) % 2048) }
            }
            var stages: [String] = []
            let codes = talker.generateCodes(
                prompt: "",
                text: "Hello world test sentence for Qwen3 MLX",
                language: "chinese",
                speakerEmbedding: spkEmbed,
                referenceTranscript: "Reference voice line for ICL",
                referenceAudioCodes: synthRefCodes,
                tokenizer: tokenizer,
                nonStreamingMode: true,
                temperature: 0.85,
                maxTokens: 4,
                onStage: { st in stages.append(st) }
            )
            print("  [OK] generateCodes (non-streaming ICL + lang lock) returned \(codes.count) frames, stages=\(stages)")
            guard !codes.isEmpty else {
                fatalError("generateCodes returned 0 frames!")
            }

            // 4. Decode codes through SpeechTokenizerDecoder
            let flatCodes = codes.flatMap { $0 }
            let codesArr = MLXArray(flatCodes).reshaped([1, codes.count, 16]).transposed(0, 2, 1)
            let wav = rawDecoder(codesArr).reshaped([-1]).asType(.float32)
            eval(wav)
            let samples = wav.asArray(Float.self)
            guard !samples.isEmpty else {
                fatalError("Decoder returned 0 audio samples!")
            }
            let bad = samples.filter { $0.isNaN || $0.isInfinite }.count
            guard bad == 0 else {
                fatalError("Decoder returned \(bad) NaN/Inf samples!")
            }
            print("  [OK] Decoded \(samples.count) finite audio samples on \(label)!")
        }
    }
}

do {
    try runSmoke(on: .cpu, label: "CPU")
    if let mtl = MTLCreateSystemDefaultDevice() {
        print("  [INFO] Metal device: \(mtl.name)")
        do {
            try runSmoke(on: .gpu, label: "Metal GPU")
        } catch {
            // Virtualized CI runners (Apple Paravirtual device) may not support full MLX Metal compute
            if mtl.name.lowercased().contains("paravirt") {
                print("  [INFO] Paravirtualized CI GPU skipped: \(error)")
            } else {
                throw error
            }
        }
    }
    print("ALL QWEN3 MLX SMOKE CHECKS PASSED!")
} catch {
    fputs("QWEN3 MLX SMOKE FAILED: \(error)\n", stderr)
    exit(1)
}
