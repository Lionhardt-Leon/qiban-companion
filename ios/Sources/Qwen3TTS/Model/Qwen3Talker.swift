import Foundation
import MLX
import MLXNN
import MLXRandom

// MARK: - Qwen3 Talker Model

nonisolated public class Qwen3Talker: Module {
    public let config: Qwen3TTSConfig
    public let codec_embedding: Embedding
    public var text_embedding: Embedding
    public let text_projection: Qwen3TextProjection
    public let codec_head: Linear
    let layers: [Qwen3DecoderLayer]
    let norm: Qwen3RMSNorm

    public let code_predictor: Qwen3CodePredictor

    private var _cachedValidMask: MLXArray?
    private var cachedValidMask: MLXArray {
        if let mask = _cachedValidMask { return mask }
        let vocabSize = config.vocab_size
        let codebookSize = 2048
        let eosTokenId: Int32 = Int32(config.codec_eos_token_id)
        let indices = MLXArray(Array(0..<Int32(vocabSize)))
        // Official Qwen3-TTS suppresses ALL control tokens [2048..3071] EXCEPT EOS (2150) — never sample pad (2148)!
        let validCodebook = indices .< Int32(codebookSize)
        let validEos = indices .== eosTokenId
        let mask = logicalOr(validCodebook, validEos)
        _cachedValidMask = mask
        return mask
    }

    public init(config: Qwen3TTSConfig) {
        self.config = config

        let qs = config.quantizationSettings

        // Zero-allocation placeholders: real weights (4-bit QuantizedEmbedding or BF16 Embedding) are loaded in load(weights:),
        // avoiding 1.38 GB of wasted FP32 random initialization on iOS!
        self.text_embedding = Embedding(weight: MLXArray.zeros([1, 1], dtype: .bfloat16))
        self.text_projection = Qwen3TextProjection(textHiddenSize: config.text_hidden_size, hiddenSize: config.hidden_size, quantization: qs)
        self.codec_embedding = Embedding(weight: MLXArray.zeros([1, 1], dtype: .bfloat16))
        self.codec_head = QuantizedLayerFactory.linear(config.hidden_size, config.vocab_size, bias: false, settings: qs)

        self.layers = (0..<config.num_hidden_layers).map { _ in Qwen3DecoderLayer(config: config) }
        self.norm = Qwen3RMSNorm(dims: config.hidden_size, eps: config.rms_norm_eps)

        let cpConfig = config.code_predictor_config
        var codePredictorConfig = CodePredictorConfig(
            hidden_size: cpConfig.hidden_size,
            num_hidden_layers: cpConfig.num_hidden_layers,
            num_attention_heads: cpConfig.num_attention_heads,
            num_key_value_heads: cpConfig.num_key_value_heads,
            head_dim: cpConfig.head_dim,
            intermediate_size: cpConfig.intermediate_size,
            rms_norm_eps: cpConfig.rms_norm_eps,
            max_position_embeddings: cpConfig.max_position_embeddings,
            rope_theta: cpConfig.rope_theta,
            vocab_size: cpConfig.vocab_size,
            num_code_groups: cpConfig.num_code_groups
        )
        codePredictorConfig.quantization = qs
        self.code_predictor = Qwen3CodePredictor(config: codePredictorConfig, talkerHiddenSize: config.hidden_size)

        super.init()
    }

    public func clearGenerationCache() {
        _cachedValidMask = nil
    }

    // Core forward pass with pre-computed embeddings
    public func callAsFunction(_ x: MLXArray, cache: [KVCache]? = nil, positionOffset: Int? = nil) -> (MLXArray, [KVCache]) {
        let (_, L) = (x.shape[0], x.shape[1])

        var mask: MLXArray? = nil
        if L > 1 {
            mask = MLXNN.MultiHeadAttention.createAdditiveCausalMask(L, dtype: x.dtype)
        }

        var offset = positionOffset ?? 0
        if positionOffset == nil, let cache = cache, let first = cache.first {
            offset = first.0.shape[2]
        }

        let positionIds = MLXArray((offset..<offset+L).map { Int32($0) }).expandedDimensions(axis: 0)

        var newCaches: [KVCache] = []
        var h = x

        for (i, layer) in layers.enumerated() {
            let layerCache: KVCache? = (cache != nil && i < cache!.count) ? cache![i] : nil
            let (out, c) = layer(h, mask: mask, cache: layerCache, positionIds: positionIds)
            h = out
            newCaches.append(c)
        }

        let output = norm(h)

        return (output, newCaches)
    }

    public func encodeText(_ inputIds: MLXArray) -> MLXArray {
        let embedded = text_embedding(inputIds)
        return text_projection(embedded)
    }

    public func encodeAudio(_ inputIds: MLXArray) -> MLXArray {
        return codec_embedding(inputIds)
    }

    // MARK: - Weight Loading

    public func load(weights: [String: MLXArray]) throws {
        var newWeights: [String: MLXArray] = [:]

        for (key, value) in weights {
            var newKey = key

            if key.hasPrefix("audio_decoder.") {
                continue
            }

            if newKey.hasPrefix("talker.") {
                newKey = String(newKey.dropFirst("talker.".count))
            }

            if newKey.hasPrefix("code_predictor.model.") {
                newKey = "code_predictor." + String(newKey.dropFirst("code_predictor.model.".count))
            }

            if newKey.hasPrefix("model.") {
                newKey = String(newKey.dropFirst("model.".count))
            }

            newWeights[newKey] = value
        }

        let usePreQuantized = config.quantization != nil

        if !usePreQuantized {
            let quantGroupSize = config.quantization_config?.group_size ?? 64
            let quantBits = config.quantization_config?.bits ?? 8
            let quantMode: QuantizationMode = config.quantization_config?.mode == "mxfp4" ? .mxfp4 : .affine

            var keysToRemove = Set<String>()
            let weightKeys = newWeights.keys.filter { $0.hasSuffix(".weight") }
            for key in weightKeys {
                guard let weight = newWeights[key] else { continue }
                let scalesKey = key.replacingOccurrences(of: ".weight", with: ".scales")
                let biasesKey = key.replacingOccurrences(of: ".weight", with: ".biases")
                guard let scales = newWeights[scalesKey] else { continue }

                if weight.dtype == .uint8 || weight.dtype == .uint16 || weight.dtype == .uint32 {
                    let biases = newWeights[biasesKey]
                    let dq = dequantized(
                        weight,
                        scales: scales,
                        biases: biases,
                        groupSize: quantGroupSize,
                        bits: quantBits,
                        mode: quantMode,
                        dtype: .float16
                    )
                    eval(dq)
                    newWeights[key] = dq
                    keysToRemove.insert(scalesKey)
                    keysToRemove.insert(biasesKey)
                }
            }
            for key in keysToRemove {
                newWeights.removeValue(forKey: key)
            }
            newWeights = newWeights.filter { !($0.key.hasSuffix(".scales") || $0.key.hasSuffix(".biases")) }
        }

        // Construct PreQuantizedEmbedding directly from safetensors (bypasses Module._items reflection cache!)
        if let teWeight = newWeights["text_embedding.weight"],
           let teScales = newWeights["text_embedding.scales"] {
            let teBiases = newWeights["text_embedding.biases"]
            let qGroup = config.quantization?.group_size ?? config.quantization_config?.group_size ?? 64
            let qBits = config.quantization?.bits ?? config.quantization_config?.bits ?? 4
            self.text_embedding = PreQuantizedEmbedding(
                weight: teWeight,
                scales: teScales,
                biases: teBiases,
                groupSize: qGroup,
                bits: qBits,
                mode: .affine
            )
            newWeights.removeValue(forKey: "text_embedding.weight")
            newWeights.removeValue(forKey: "text_embedding.scales")
            newWeights.removeValue(forKey: "text_embedding.biases")
        }

        let params = ModuleParameters.unflattened(newWeights)
        try self.update(parameters: params, verify: .none)

        // Manually load code predictor weights (arrays need explicit handling)
        func loadQuantizedLinear(_ module: Linear, prefix: String) throws -> Bool {
            guard let w = newWeights["\(prefix).weight"] else { return false }
            var params: [String: MLXArray] = ["weight": w]
            if let s = newWeights["\(prefix).scales"] {
                params["scales"] = s
            }
            if let b = newWeights["\(prefix).biases"] {
                params["biases"] = b
            }
            let p = ModuleParameters.unflattened(params)
            try module.update(parameters: p, verify: .none)
            return true
        }

        let numCodeEmbeddings = code_predictor.codec_embedding.count
        for i in 0..<numCodeEmbeddings {
            if let w = newWeights["code_predictor.codec_embedding.\(i).weight"] {
                let moduleParams = ModuleParameters.unflattened(["weight": w])
                try code_predictor.codec_embedding[i].update(parameters: moduleParams, verify: .none)
            }
        }

        let numLmHeads = code_predictor.lm_head.count
        for i in 0..<numLmHeads {
            _ = try loadQuantizedLinear(code_predictor.lm_head[i], prefix: "code_predictor.lm_head.\(i)")
        }

        if let w = newWeights["code_predictor.norm.weight"] {
            let moduleParams = ModuleParameters.unflattened(["weight": w])
            try code_predictor.norm.update(parameters: moduleParams, verify: .none)
        }

        if let proj = code_predictor.small_to_mtp_projection {
            var params: [String: MLXArray] = [:]
            if let w = newWeights["code_predictor.small_to_mtp_projection.weight"] {
                params["weight"] = w
            }
            if let b = newWeights["code_predictor.small_to_mtp_projection.bias"] {
                params["bias"] = b
            }
            if let s = newWeights["code_predictor.small_to_mtp_projection.scales"] {
                params["scales"] = s
            }
            if let bi = newWeights["code_predictor.small_to_mtp_projection.biases"] {
                params["biases"] = bi
            }
            if !params.isEmpty {
                let moduleParams = ModuleParameters.unflattened(params)
                try proj.update(parameters: moduleParams, verify: .none)
            }
        }

        let numCpLayers = code_predictor.layers.count
        for i in 0..<numCpLayers {
            let prefix = "code_predictor.layers.\(i)"
            let layer = code_predictor.layers[i]

            if let w = newWeights["\(prefix).input_layernorm.weight"] {
                let p = ModuleParameters.unflattened(["weight": w])
                try layer.input_layernorm.update(parameters: p, verify: .none)
            }

            if let w = newWeights["\(prefix).post_attention_layernorm.weight"] {
                let p = ModuleParameters.unflattened(["weight": w])
                try layer.post_attention_layernorm.update(parameters: p, verify: .none)
            }

            _ = try loadQuantizedLinear(layer.self_attn.q_proj, prefix: "\(prefix).self_attn.q_proj")
            _ = try loadQuantizedLinear(layer.self_attn.k_proj, prefix: "\(prefix).self_attn.k_proj")
            _ = try loadQuantizedLinear(layer.self_attn.v_proj, prefix: "\(prefix).self_attn.v_proj")
            _ = try loadQuantizedLinear(layer.self_attn.o_proj, prefix: "\(prefix).self_attn.o_proj")

            if let w = newWeights["\(prefix).self_attn.q_norm.weight"] {
                let p = ModuleParameters.unflattened(["weight": w])
                try layer.self_attn.q_norm.update(parameters: p, verify: .none)
            }
            if let w = newWeights["\(prefix).self_attn.k_norm.weight"] {
                let p = ModuleParameters.unflattened(["weight": w])
                try layer.self_attn.k_norm.update(parameters: p, verify: .none)
            }

            _ = try loadQuantizedLinear(layer.mlp.gate_proj, prefix: "\(prefix).mlp.gate_proj")
            _ = try loadQuantizedLinear(layer.mlp.up_proj, prefix: "\(prefix).mlp.up_proj")
            _ = try loadQuantizedLinear(layer.mlp.down_proj, prefix: "\(prefix).mlp.down_proj")
        }

        guard text_embedding.weight.shape[0] > 1,
              codec_embedding.weight.shape[0] > 1,
              let firstLayer = layers.first, firstLayer.self_attn.q_proj.weight.shape[0] > 1 else {
            throw Qwen3TTSError.weightLoadIncomplete("text=\(text_embedding.weight.shape) codec=\(codec_embedding.weight.shape)")
        }
    }

    // MARK: - Token Sampling

    func sampleToken(
        logits: MLXArray,
        temperature: Float = 0.9,
        topK: Int = 0,
        eosTokenId: Int32 = 2150,
        repetitionPenalty: Float = 1.05,
        generatedTokenSet: Set<Int32>? = nil
    ) -> MLXArray {
        var logits = logits

        if logits.shape.count == 3 {
            logits = logits[0..., (logits.shape[1] - 1)..<logits.shape[1], 0...].squeezed(axis: 1)
        }

        if let uniqueTokens = generatedTokenSet, !uniqueTokens.isEmpty, repetitionPenalty != 1.0 {
            let vocabSize = logits.shape.last!
            var penaltyValues = [Float](repeating: 1.0, count: vocabSize)
            for token in uniqueTokens {
                let idx = Int(token)
                if idx < vocabSize {
                    penaltyValues[idx] = repetitionPenalty
                }
            }
            let penaltyArray = MLXArray(penaltyValues).expandedDimensions(axis: 0)
            // Official HF RepetitionPenaltyLogitsProcessor: negative logits multiply, positive logits divide!
            logits = which(logits .< 0, logits * penaltyArray, logits / penaltyArray)
        }

        if temperature > 0 {
            logits = logits / temperature
        } else {
            return argMax(logits, axis: -1)
        }

        if topK > 0 && topK < logits.shape.last! {
            let vocabSize = logits.shape.last!
            let k = min(topK, vocabSize)
            let topValues = top(logits, k: k, axis: -1)
            let threshold = topValues.min(axis: -1, keepDims: true)
            let mask = logits .< threshold
            logits = which(mask, MLXArray(-Float.infinity), logits)
        }

        let vocabSize = logits.shape.last!
        if vocabSize == config.vocab_size {
            logits = which(cachedValidMask, logits, MLXArray(-Float.infinity))
        }

        return MLXRandom.categorical(logits, axis: -1)
    }

    // MARK: - Generation

    private func resolveLanguageId(language: String?, text: String) -> Int? {
        if let explicit = language?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(), !explicit.isEmpty, explicit != "auto" {
            let alias: String
            switch explicit {
            case "zh", "zh-cn", "zh-tw", "cn": alias = "chinese"
            case "ja", "jp": alias = "japanese"
            case "en", "en-us": alias = "english"
            case "ko", "kr": alias = "korean"
            default: alias = explicit
            }
            if let id = config.codec_language_id[alias] { return id }
        }
        // Auto-detect Japanese (Hiragana/Katakana) vs Chinese (CJK) from text
        var hasKana = false
        var hasCJK = false
        for scalar in text.unicodeScalars {
            let v = scalar.value
            if (0x3040...0x309F).contains(v) || (0x30A0...0x30FF).contains(v) { hasKana = true; break }
            if (0x4E00...0x9FFF).contains(v) { hasCJK = true }
        }
        if hasKana { return config.codec_language_id["japanese"] }
        if hasCJK { return config.codec_language_id["chinese"] }
        return nil
    }

    /// Generate audio codes without decoding (for batch decoding later).
    public func generateCodes(
        prompt: String,
        text: String,
        language: String? = nil,
        instruct: String? = nil,
        speakerEmbedding: MLXArray? = nil,
        referenceTranscript: String? = nil,
        referenceAudioCodes: [[Int32]]? = nil,
        tokenizer: Qwen3Tokenizer,
        nonStreamingMode: Bool = true,
        temperature: Float = 0.85,
        detailTemperature: Float? = nil,
        code0TopK: Int = 50,
        code0RepetitionPenalty: Float = 1.05,
        maxTokens: Int = 1200,
        onStage: ((String) -> Void)? = nil,
        isCancelled: (() -> Bool)? = nil
    ) -> [[Int32]] {
        // Detail codes (1-15) use slightly lower temperature for clean acoustic timbre;
        // code0 (semantic/prosodic) keeps user-specified temperature for natural inflection.
        let resolvedDetailTemp = detailTemperature ?? max(0.35, temperature * 0.85)
        let useICL = referenceAudioCodes != nil && !(referenceAudioCodes!.isEmpty) && referenceTranscript != nil && !referenceTranscript!.isEmpty
        let speakerName = prompt.lowercased()
        let speakerId = config.spk_id[speakerName]
        let languageId = resolveLanguageId(language: language, text: text)
        let debugGenEntry = ProcessInfo.processInfo.environment["DUPER_DEBUG_GENERATION"] == "1"
        if debugGenEntry { print("DEBUG [generateCodes]: entry prompt='\(prompt.prefix(30))' text='\(text.prefix(30))' langId=\(languageId as Any) nonStream=\(nonStreamingMode) useICL=\(useICL)"); fflush(stdout) }

        onStage?("gen_tok")
        let chatText = "<|im_start|>assistant\n\(text)<|im_end|>\n<|im_start|>assistant\n"
        let inputIds = tokenizer.encode(text: chatText).asType(.int32)
        if debugGenEntry { print("DEBUG [generateCodes]: inputIds shape=\(inputIds.shape)"); fflush(stdout) }

        let minTokens = 9
        guard inputIds.shape[1] >= minTokens else {
            if debugGenEntry { print("DEBUG [generateCodes]: input too short (\(inputIds.shape[1]) < \(minTokens))") }
            return []
        }

        onStage?("gen_embed")
        let ttsTokens = MLXArray([Int32(config.tts_bos_token_id), Int32(config.tts_eos_token_id), Int32(config.tts_pad_token_id)]).expandedDimensions(axis: 0)
        let ttsEmbeds = text_projection(text_embedding(ttsTokens))
        let ttsBosEmbed = ttsEmbeds[0..., 0..<1, 0...]
        let ttsEosEmbed = ttsEmbeds[0..., 1..<2, 0...]
        let ttsPadEmbed = ttsEmbeds[0..., 2..<3, 0...]

        // Official codec prefill with explicit language token (Chinese=2055 / Japanese=2058) when known!
        let codecPrefillIds: [Int32]
        if let langId = languageId {
            codecPrefillIds = [
                Int32(config.codec_think_id),
                Int32(config.codec_think_bos_id),
                Int32(langId),
                Int32(config.codec_think_eos_id)
            ]
        } else {
            codecPrefillIds = [
                Int32(config.codec_nothink_id),
                Int32(config.codec_think_bos_id),
                Int32(config.codec_think_eos_id)
            ]
        }
        let codecPrefill = MLXArray(codecPrefillIds).expandedDimensions(axis: 0)
        var codecEmbed = codec_embedding(codecPrefill)

        let codecSuffix = MLXArray([Int32(config.codec_pad_id), Int32(config.codec_bos_id)]).expandedDimensions(axis: 0)
        let codecSuffixEmbed = codec_embedding(codecSuffix)

        if let spkId = speakerId {
            let speakerIds = MLXArray([Int32(spkId)]).expandedDimensions(axis: 0)
            let speakerEmbed = codec_embedding(speakerIds)
            codecEmbed = concatenated([codecEmbed, speakerEmbed, codecSuffixEmbed], axis: 1)
        } else if let spkEmbed = speakerEmbedding {
            let speakerEmbed = spkEmbed.asType(codecEmbed.dtype).reshaped([1, 1, -1])
            codecEmbed = concatenated([codecEmbed, speakerEmbed, codecSuffixEmbed], axis: 1)
        } else {
            codecEmbed = concatenated([codecEmbed, codecSuffixEmbed], axis: 1)
        }

        let roleEmbed = text_projection(text_embedding(inputIds[0..., 0..<3]))

        let padCount = codecEmbed.shape[1] - 2
        let padEmbeds = tiled(ttsPadEmbed, repetitions: [1, padCount, 1])
        var combinedEmbed = concatenated([padEmbeds, ttsBosEmbed], axis: 1)
        combinedEmbed = combinedEmbed + codecEmbed[0..., 0..<(codecEmbed.shape[1]-1), 0...]

        var instructEmbed: MLXArray? = nil
        if let instructText = instruct, !instructText.isEmpty {
            let formatted = "<|im_start|>user\n\(instructText)<|im_end|>\n"
            let instructIdsArray: [Int32] = tokenizer.encode(text: formatted)
            let instructIds = MLXArray(instructIdsArray).expandedDimensions(axis: 0)
            instructEmbed = text_projection(text_embedding(instructIds))
        } else if !prompt.isEmpty && speakerId == nil && speakerEmbedding == nil {
            let formatted = "<|im_start|>user\n\(prompt)<|im_end|>\n"
            let instructIdsArray: [Int32] = tokenizer.encode(text: formatted)
            let instructIds = MLXArray(instructIdsArray).expandedDimensions(axis: 0)
            instructEmbed = text_projection(text_embedding(instructIds))
        }

        var inputEmbeds: MLXArray
        if let instructEmbedding = instructEmbed {
            inputEmbeds = concatenated([instructEmbedding, roleEmbed, combinedEmbed], axis: 1)
        } else {
            inputEmbeds = concatenated([roleEmbed, combinedEmbed], axis: 1)
        }

        let numCodeGroups = config.code_predictor_config.num_code_groups
        let targetTextIds = inputIds[0..., 3..<(inputIds.shape[1] - 5)]
        var trailingTextHidden: MLXArray
        let isNonStreamingEffective: Bool

        if useICL, let refFrames = referenceAudioCodes, let refTranscript = referenceTranscript {
            // Official modeling_qwen3_tts.py::generate_icl_prompt (ALL 16 codebooks summed + ref_text + target_text)!
            let refChat = "<|im_start|>assistant\n\(refTranscript)<|im_end|>\n"
            let refChatIds = tokenizer.encode(text: refChat).asType(.int32)
            let refOnlyIds = refChatIds.shape[1] > 5 ? refChatIds[0..., 3..<(refChatIds.shape[1] - 2)] : refChatIds
            let fullTextIds = concatenated([refOnlyIds, targetTextIds], axis: 1)
            let iclTextEmbed = concatenated([text_projection(text_embedding(fullTextIds)), ttsEosEmbed], axis: 1)

            // Sum ALL 16 codebooks across every reference frame: shape [1, T_ref, D]
            let tRef = refFrames.count
            var code0Vec = [Int32](repeating: 0, count: tRef)
            for t in 0..<tRef { code0Vec[t] = refFrames[t][0] }
            var refCodecSum = codec_embedding(MLXArray(code0Vec).expandedDimensions(axis: 0))
            for g in 1..<min(numCodeGroups, refFrames[0].count) {
                guard g - 1 < code_predictor.codec_embedding.count else { break }
                var gVec = [Int32](repeating: 0, count: tRef)
                for t in 0..<tRef { gVec[t] = refFrames[t][g] }
                refCodecSum = refCodecSum + code_predictor.codec_embedding[g - 1](MLXArray(gVec).expandedDimensions(axis: 0))
            }
            let bosCodec = codec_embedding(MLXArray([Int32(config.codec_bos_id)]).expandedDimensions(axis: 0))
            let iclCodecEmbed = concatenated([bosCodec, refCodecSum], axis: 1)

            let textLen = iclTextEmbed.shape[1]
            let codecLen = iclCodecEmbed.shape[1]
            if nonStreamingMode {
                let padCodec = codec_embedding(MLXArray([Int32](repeating: Int32(config.codec_pad_id), count: textLen)).expandedDimensions(axis: 0))
                let padText = tiled(ttsPadEmbed, repetitions: [1, codecLen, 1])
                let iclPrompt = concatenated([iclTextEmbed + padCodec, iclCodecEmbed + padText], axis: 1)
                inputEmbeds = concatenated([inputEmbeds, iclPrompt], axis: 1)
                trailingTextHidden = ttsPadEmbed
                isNonStreamingEffective = true
            } else if textLen > codecLen {
                let iclPrompt = iclTextEmbed[0..., 0..<codecLen, 0...] + iclCodecEmbed
                inputEmbeds = concatenated([inputEmbeds, iclPrompt], axis: 1)
                trailingTextHidden = iclTextEmbed[0..., codecLen..., 0...]
                isNonStreamingEffective = false
            } else {
                let extraPad = tiled(ttsPadEmbed, repetitions: [1, codecLen - textLen, 1])
                let paddedText = concatenated([iclTextEmbed, extraPad], axis: 1)
                inputEmbeds = concatenated([inputEmbeds, paddedText + iclCodecEmbed], axis: 1)
                trailingTextHidden = ttsPadEmbed
                isNonStreamingEffective = true
            }
        } else if nonStreamingMode {
            // Official non_streaming_mode=True (modeling_qwen3_tts.py:2203-2227):
            // Feeds ENTIRE sentence [targetText + tts_eos] + codec_pad BEFORE codec_bos so first syllable is NEVER swallowed!
            let fullTextBlock = concatenated([text_projection(text_embedding(targetTextIds)), ttsEosEmbed], axis: 1)
            let textLen = fullTextBlock.shape[1]
            let padCodecBlock = codec_embedding(MLXArray([Int32](repeating: Int32(config.codec_pad_id), count: textLen)).expandedDimensions(axis: 0))
            let bosStep = ttsPadEmbed + codecEmbed[0..., (codecEmbed.shape[1]-1)..., 0...]
            inputEmbeds = concatenated([inputEmbeds, fullTextBlock + padCodecBlock, bosStep], axis: 1)
            trailingTextHidden = ttsPadEmbed
            isNonStreamingEffective = true
        } else {
            let firstTextEmbed = text_projection(text_embedding(inputIds[0..., 3..<4])) + codecEmbed[0..., (codecEmbed.shape[1]-1)..., 0...]
            inputEmbeds = concatenated([inputEmbeds, firstTextEmbed], axis: 1)
            let trailingLen = inputIds.shape[1] - 4 - 5
            if trailingLen > 0 {
                trailingTextHidden = text_projection(text_embedding(inputIds[0..., 4..<(inputIds.shape[1]-5)]))
                trailingTextHidden = concatenated([trailingTextHidden, ttsEosEmbed], axis: 1)
            } else {
                trailingTextHidden = ttsEosEmbed
            }
            isNonStreamingEffective = false
        }

        let debugGen = ProcessInfo.processInfo.environment["DUPER_DEBUG_GENERATION"] == "1"
        if debugGen { print("DEBUG [generateCodes]: inputEmbeds shape=\(inputEmbeds.shape) nonStream=\(isNonStreamingEffective)") }
        onStage?("gen_prefill")
        var (h, cache) = self.callAsFunction(inputEmbeds, cache: nil, positionOffset: nil)
        var positionOffset = inputEmbeds.shape[1]
        if debugGen { print("DEBUG [generateCodes]: prefill done, h shape=\(h.shape), positionOffset=\(positionOffset)") }

        var generatedCodes: [[Int32]] = []
        let eosTokenId: Int32 = Int32(config.codec_eos_token_id)
        let padTokenId: Int32 = Int32(config.codec_pad_id)
        var trailingIdx = 0
        var consecutivePad = 0
        if debugGen { print("DEBUG [generateCodes]: numCodeGroups=\(numCodeGroups), code_predictor embeddings=\(code_predictor.codec_embedding.count), lm_heads=\(code_predictor.lm_head.count)") }

        var logits = codec_head.callMatchingDType(h)
        eval(h, logits)
        onStage?("gen_step0")

        var generatedCode0Tokens: [Int32] = []
        var generatedCode0TokensSet: Set<Int32> = []
        var generatedCodePredictorSets: [Set<Int32>] = Array(repeating: Set(), count: numCodeGroups - 1)

        // Pre-compute EOS/pad mask once — vocabSize is constant across steps
        let vocabSizeForMask = logits.shape.last!
        var eosMaskValues = [Float](repeating: 0.0, count: vocabSizeForMask)
        if Int(eosTokenId) < vocabSizeForMask { eosMaskValues[Int(eosTokenId)] = -Float.infinity }
        if Int(padTokenId) < vocabSizeForMask { eosMaskValues[Int(padTokenId)] = -Float.infinity }
        let eosMaskArray = MLXArray(eosMaskValues).expandedDimensions(axis: 0)

        let totalTextTokens = trailingTextHidden.shape[1]
        let minNewTokens = isNonStreamingEffective ? 4 : totalTextTokens

        for step in 0..<maxTokens {
            if Task.isCancelled || isCancelled?() == true { break }
            var shouldBreak = false
            autoreleasepool {
                if debugGen && (step < 3 || step % 50 == 0) {
                    print("DEBUG [generateCodes]: step \(step), logits shape=\(logits.shape), trailingIdx=\(trailingIdx)/\(totalTextTokens)")
                }

                let suppressEos = isNonStreamingEffective ? (step < minNewTokens) : (trailingIdx < totalTextTokens)

                var samplingLogits = logits.asType(.float32)
                if suppressEos {
                    samplingLogits = samplingLogits + eosMaskArray
                }

                let nextToken = sampleToken(
                    logits: samplingLogits,
                    temperature: temperature,
                    topK: code0TopK,
                    repetitionPenalty: code0RepetitionPenalty,
                    generatedTokenSet: generatedCode0TokensSet.isEmpty ? nil : generatedCode0TokensSet
                )
                let code0Value = nextToken[0].asType(.int32).item(Int32.self)
                if debugGen && step < 3 { print("DEBUG [generateCodes]: step \(step) code0=\(code0Value)") }

                if code0Value == eosTokenId {
                    shouldBreak = true
                    return
                } else if code0Value == padTokenId {
                    consecutivePad += 1
                    if consecutivePad > 6 {
                        shouldBreak = true
                        return
                    }
                } else {
                    consecutivePad = 0
                }

                var codeTokens: [Int32] = [code0Value]
                let nextTokenArray = nextToken.asType(.int32).expandedDimensions(axis: 0)
                let codeHidden = h[0..., (h.shape[1]-1)..<h.shape[1], 0...]
                var codePredictorCache: [KVCache]? = nil

                for codeIdx in 0..<(numCodeGroups - 1) {
                    let codeInput: MLXArray
                    if codeIdx == 0 {
                        let code0Embed = codec_embedding(nextTokenArray)
                        codeInput = concatenated([codeHidden.asType(code0Embed.dtype), code0Embed], axis: 1)
                    } else {
                        guard codeIdx < codeTokens.count else { break }
                        guard codeIdx - 1 < code_predictor.codec_embedding.count else { break }
                        let prevCode = MLXArray([codeTokens[codeIdx]]).expandedDimensions(axis: 0)
                        codeInput = code_predictor.codec_embedding[codeIdx - 1](prevCode)
                    }
                    let (codeLogits, newCodeCache) = code_predictor(codeInput, cache: codePredictorCache, generationStep: codeIdx)
                    codePredictorCache = newCodeCache

                    let codeToken = sampleToken(
                        logits: codeLogits.asType(.float32),
                        temperature: resolvedDetailTemp,
                        topK: 50,
                        generatedTokenSet: generatedCodePredictorSets[codeIdx].isEmpty ? nil : generatedCodePredictorSets[codeIdx]
                    )
                    let codeValue = codeToken[0].asType(.int32).item(Int32.self)
                    codeTokens.append(codeValue)
                    generatedCodePredictorSets[codeIdx].insert(codeValue)
                }

                if step == 0 {
                    onStage?("gen_loop")
                }
                if debugGen && step < 3 { print("DEBUG [generateCodes]: step \(step) codeTokens=\(codeTokens.count) values=\(codeTokens.prefix(4))") }
                generatedCodes.append(codeTokens)
                generatedCode0Tokens.append(code0Value)
                generatedCode0TokensSet.insert(code0Value)
                codePredictorCache = nil

                let textEmbed: MLXArray
                if !isNonStreamingEffective && trailingIdx < trailingTextHidden.shape[1] {
                    textEmbed = trailingTextHidden[0..., trailingIdx..<(trailingIdx + 1), 0...]
                    trailingIdx += 1
                } else {
                    textEmbed = ttsPadEmbed
                }

                var codecEmbedSum = codec_embedding(nextTokenArray)
                for i in 0..<(numCodeGroups - 1) {
                    guard i + 1 < codeTokens.count else { break }
                    guard i < code_predictor.codec_embedding.count else { break }
                    let codeVal = MLXArray([codeTokens[i + 1]]).expandedDimensions(axis: 0)
                    codecEmbedSum = codecEmbedSum + code_predictor.codec_embedding[i](codeVal)
                }
                eval(codecEmbedSum)

                inputEmbeds = textEmbed + codecEmbedSum
                eval(inputEmbeds)
                let (hStep, cStep) = self.callAsFunction(inputEmbeds, cache: cache, positionOffset: positionOffset)
                h = hStep
                cache = cStep
                logits = codec_head.callMatchingDType(h)
                positionOffset += 1

                if (step + 1) % 8 == 0 {
                    cache = trimKVCache(cache, maxWindow: maxKVCacheWindow)
                    eval(h, logits)
                    Stream.defaultStream(Device.defaultDevice()).synchronize()
                    Memory.clearCache()
                }
            }
            if shouldBreak { break }
        }

        cache = []
        h = MLXArray([])
        logits = MLXArray([])
        inputEmbeds = MLXArray([])
        Stream.defaultStream(Device.defaultDevice()).synchronize()
        Memory.clearCache()

        let validCodes = generatedCodes.filter { frame in
            guard let firstCode = frame.first else { return false }
            return firstCode >= 0 && firstCode < 2048
        }

        return validCodes
    }

    /// Generate audio codes and decode to audio samples.
    public func generate(
        prompt: String,
        text: String,
        language: String? = nil,
        instruct: String? = nil,
        speakerEmbedding: MLXArray? = nil,
        referenceTranscript: String? = nil,
        referenceAudioCodes: [[Int32]]? = nil,
        tokenizer: Qwen3Tokenizer,
        decoder: AudioDecoder,
        nonStreamingMode: Bool = true,
        temperature: Float = 0.85,
        detailTemperature: Float? = nil,
        code0TopK: Int = 50,
        code0RepetitionPenalty: Float = 1.05,
        maxTokens: Int = 1200,
        onStage: ((String) -> Void)? = nil,
        isCancelled: (() -> Bool)? = nil
    ) -> [Float] {
        let generatedCodes = generateCodes(
            prompt: prompt,
            text: text,
            language: language,
            instruct: instruct,
            speakerEmbedding: speakerEmbedding,
            referenceTranscript: referenceTranscript,
            referenceAudioCodes: referenceAudioCodes,
            tokenizer: tokenizer,
            nonStreamingMode: nonStreamingMode,
            temperature: temperature,
            detailTemperature: detailTemperature,
            code0TopK: code0TopK,
            code0RepetitionPenalty: code0RepetitionPenalty,
            maxTokens: maxTokens,
            onStage: onStage,
            isCancelled: isCancelled
        )

        guard !generatedCodes.isEmpty, !(Task.isCancelled || isCancelled?() == true) else {
            return []
        }

        onStage?("gen_decode")
        let numCodeGroups = config.code_predictor_config.num_code_groups
        // Low-RAM chunked vocoder decode (20 frames/chunk + 6-frame left context) so iOS never spikes on ConvTranspose!
        // When ICL reference codes are available, seed initial leftContext with the tail of referenceAudioCodes for seamless acoustic continuity!
        let samplesPerFrame = 1920
        let decodeChunkSize = 20
        let leftContextSize = 6
        var samples: [Float] = []
        samples.reserveCapacity(generatedCodes.count * samplesPerFrame)
        var leftContext: [[Int32]] = (referenceAudioCodes?.suffix(leftContextSize)).map(Array.init) ?? []
        var pos = 0
        while pos < generatedCodes.count {
            if Task.isCancelled || isCancelled?() == true { return [] }
            autoreleasepool {
                let endPos = min(pos + decodeChunkSize, generatedCodes.count)
                let batchCodes = leftContext + Array(generatedCodes[pos..<endPos])
                let flatCodes: [Int32] = batchCodes.flatMap { $0 }
                let codesArray = MLXArray(flatCodes).reshaped([1, batchCodes.count, numCodeGroups])
                let audio = decoder.mlxDecode(codes: codesArray)
                let flatAudio = audio.reshaped([-1]).asType(.float32)
                eval(flatAudio)
                var chunkSamples = flatAudio.asArray(Float.self)
                let dropCount = leftContext.count * samplesPerFrame
                if dropCount > 0 && chunkSamples.count > dropCount {
                    chunkSamples = Array(chunkSamples.dropFirst(dropCount))
                }
                samples.append(contentsOf: chunkSamples)
                leftContext = Array(generatedCodes[max(0, endPos - leftContextSize)..<endPos])
                pos = endPos
            }
            Stream.defaultStream(Device.defaultDevice()).synchronize()
            Memory.clearCache()
        }
        onStage?("gen_done")

        guard !samples.isEmpty else {
            return []
        }

        let hasInvalid = samples.contains { $0.isNaN || $0.isInfinite }
        if hasInvalid {
            return samples.map { val in
                if val.isNaN || val.isInfinite { return 0.0 }
                return max(-1.0, min(1.0, val))
            }
        }

        return samples
    }

    /// Stream audio generation, yielding code chunks for incremental decoding.
    public func generateStream(
        prompt: String,
        text: String,
        instruct: String? = nil,
        speakerEmbedding: MLXArray? = nil,
        referenceTranscript: String? = nil,
        referenceAudioCodes: [[Int32]]? = nil,
        tokenizer: Qwen3Tokenizer,
        temperature: Float = 0.9,
        detailTemperature: Float? = nil,
        code0TopK: Int = 80,
        code0RepetitionPenalty: Float = 1.15,
        maxTokens: Int = 1200,
        chunkSize: Int = 12
    ) -> AsyncThrowingStream<[[Int32]], Error> {
        let model = self
        let config = self.config
        let resolvedDetailTemp = detailTemperature ?? max(0.3, temperature * 0.65)

        let useICL = referenceAudioCodes != nil && referenceTranscript != nil && !referenceTranscript!.isEmpty

        return AsyncThrowingStream<[[Int32]], Error> { (continuation: AsyncThrowingStream<[[Int32]], Error>.Continuation) in
            Task {
                let speakerName = prompt.lowercased()
                let speakerId = config.spk_id[speakerName]

                let chatText = "<|im_start|>assistant\n\(text)<|im_end|>\n<|im_start|>assistant\n"
                let inputIds = tokenizer.encode(text: chatText).asType(.int32)

                let minTokens = 9
                guard inputIds.shape[1] >= minTokens else {
                    continuation.finish()
                    return
                }

                let ttsTokens = MLXArray([Int32(config.tts_bos_token_id), Int32(config.tts_eos_token_id), Int32(config.tts_pad_token_id)]).expandedDimensions(axis: 0)
                let ttsEmbeds = model.text_projection(model.text_embedding(ttsTokens))
                let ttsBosEmbed = ttsEmbeds[0..., 0..<1, 0...]
                let ttsEosEmbed = ttsEmbeds[0..., 1..<2, 0...]
                let ttsPadEmbed = ttsEmbeds[0..., 2..<3, 0...]

                let codecPrefill = MLXArray([
                    Int32(config.codec_nothink_id),
                    Int32(config.codec_think_bos_id),
                    Int32(config.codec_think_eos_id)
                ]).expandedDimensions(axis: 0)
                var codecEmbed = model.codec_embedding(codecPrefill)

                let codecSuffix = MLXArray([Int32(config.codec_pad_id), Int32(config.codec_bos_id)]).expandedDimensions(axis: 0)
                let codecSuffixEmbed = model.codec_embedding(codecSuffix)

                if let spkId = speakerId {
                    let speakerIds = MLXArray([Int32(spkId)]).expandedDimensions(axis: 0)
                    let speakerEmbed = model.codec_embedding(speakerIds)
                    codecEmbed = concatenated([codecEmbed, speakerEmbed, codecSuffixEmbed], axis: 1)
                } else if let spkEmbed = speakerEmbedding {
                    let speakerEmbed = spkEmbed.reshaped([1, 1, -1])
                    codecEmbed = concatenated([codecEmbed, speakerEmbed, codecSuffixEmbed], axis: 1)
                } else {
                    codecEmbed = concatenated([codecEmbed, codecSuffixEmbed], axis: 1)
                }

                let roleEmbed = model.text_projection(model.text_embedding(inputIds[0..., 0..<3]))

                let padCount = codecEmbed.shape[1] - 2
                let padEmbeds = tiled(ttsPadEmbed, repetitions: [1, padCount, 1])
                var combinedEmbed = concatenated([padEmbeds, ttsBosEmbed], axis: 1)
                combinedEmbed = combinedEmbed + codecEmbed[0..., 0..<(codecEmbed.shape[1]-1), 0...]

                var instructEmbed: MLXArray? = nil
                if let instructText = instruct, !instructText.isEmpty {
                    // Explicit instruct text (VoiceDesign or CustomVoice mode)
                    let formatted = "<|im_start|>user\n\(instructText)<|im_end|>\n"
                    let instructIdsArray: [Int32] = tokenizer.encode(text: formatted)
                    let instructIds = MLXArray(instructIdsArray).expandedDimensions(axis: 0)
                    instructEmbed = model.text_projection(model.text_embedding(instructIds))
                } else if useICL, let refCodes = referenceAudioCodes, let refTranscript = referenceTranscript {
                    // In-context learning: prepend reference transcript + reference audio semantic codes
                    let refText = "<|im_start|>user\n\(refTranscript)<|im_end|>\n"
                    let refTextIds: [Int32] = tokenizer.encode(text: refText)
                    let refTextEmbed = model.text_projection(model.text_embedding(MLXArray(refTextIds).expandedDimensions(axis: 0)))

                    let numFrames = refCodes.first?.count ?? 0
                    if numFrames > 0 && !refCodes.isEmpty {
                        let semanticCodes = MLXArray(refCodes[0]).expandedDimensions(axis: 0)
                        let refAudioEmbed = model.codec_embedding(semanticCodes)
                        instructEmbed = concatenated([refTextEmbed, refAudioEmbed], axis: 1)
                    } else {
                        instructEmbed = refTextEmbed
                    }
                } else if !prompt.isEmpty && speakerId == nil && speakerEmbedding == nil {
                    // Backward compat: treat prompt as instruct when no speaker resolved
                    let formatted = "<|im_start|>user\n\(prompt)<|im_end|>\n"
                    let instructIdsArray: [Int32] = tokenizer.encode(text: formatted)
                    let instructIds = MLXArray(instructIdsArray).expandedDimensions(axis: 0)
                    instructEmbed = model.text_projection(model.text_embedding(instructIds))
                }

                var inputEmbeds: MLXArray
                if let instructEmbedding = instructEmbed {
                    inputEmbeds = concatenated([instructEmbedding, roleEmbed, combinedEmbed], axis: 1)
                } else {
                    inputEmbeds = concatenated([roleEmbed, combinedEmbed], axis: 1)
                }

                let firstTextEmbed = model.text_projection(model.text_embedding(inputIds[0..., 3..<4])) + codecEmbed[0..., (codecEmbed.shape[1]-1)..., 0...]
                inputEmbeds = concatenated([inputEmbeds, firstTextEmbed], axis: 1)

                let trailingLen = inputIds.shape[1] - 4 - 5
                var trailingTextHidden: MLXArray
                if trailingLen > 0 {
                    trailingTextHidden = model.text_projection(model.text_embedding(inputIds[0..., 4..<(inputIds.shape[1]-5)]))
                    trailingTextHidden = concatenated([trailingTextHidden, ttsEosEmbed], axis: 1)
                } else {
                    trailingTextHidden = ttsEosEmbed
                }

                var (h, cache) = model.callAsFunction(inputEmbeds, cache: nil, positionOffset: nil)
                var positionOffset = inputEmbeds.shape[1]

                var chunkCodes: [[Int32]] = []
                let eosTokenId: Int32 = Int32(config.codec_eos_token_id)
                let padTokenId: Int32 = Int32(config.codec_pad_id)
                var trailingIdx = 0
                var consecutivePad = 0
                let numCodeGroups = config.code_predictor_config.num_code_groups

                var logits = model.codec_head.callMatchingDType(h)

                var generatedCode0Tokens: [Int32] = []
                var generatedCode0TokensSet: Set<Int32> = []

                // Pre-compute EOS/pad mask once — vocabSize is constant across steps
                let streamVocabSize = logits.shape.last!
                var streamEosMaskValues = [Float](repeating: 0.0, count: streamVocabSize)
                if Int(eosTokenId) < streamVocabSize { streamEosMaskValues[Int(eosTokenId)] = -Float.infinity }
                if Int(padTokenId) < streamVocabSize { streamEosMaskValues[Int(padTokenId)] = -Float.infinity }
                let streamEosMaskArray = MLXArray(streamEosMaskValues).expandedDimensions(axis: 0)

                let totalTextTokens = trailingTextHidden.shape[1]

                for step in 0..<maxTokens {
                    if Task.isCancelled {
                        break
                    }

                    let hasRemainingText = trailingIdx < totalTextTokens

                    var samplingLogits = logits.asType(.float32)
                    if hasRemainingText {
                        samplingLogits = samplingLogits + streamEosMaskArray
                    }

                    let nextToken = model.sampleToken(
                        logits: samplingLogits,
                        temperature: temperature,
                        topK: code0TopK,
                        repetitionPenalty: code0RepetitionPenalty,
                        generatedTokenSet: generatedCode0TokensSet.isEmpty ? nil : generatedCode0TokensSet
                    )
                    let code0Value = nextToken[0].asType(.int32).item(Int32.self)

                    if code0Value == eosTokenId {
                        break
                    } else if code0Value == padTokenId {
                        consecutivePad += 1
                        if consecutivePad > 6 {
                            break
                        }
                    } else {
                        consecutivePad = 0
                    }

                    var codeTokens: [Int32] = [code0Value]
                    let nextTokenArray = nextToken.asType(.int32).expandedDimensions(axis: 0)
                    let codeHidden = h[0..., (h.shape[1]-1)..<h.shape[1], 0...]
                    var codePredictorCache: [KVCache]? = nil

                    for codeIdx in 0..<(numCodeGroups - 1) {
                        let codeInput: MLXArray

                        if codeIdx == 0 {
                            let code0Embed = model.codec_embedding(nextTokenArray)
                            codeInput = concatenated([codeHidden.asType(code0Embed.dtype), code0Embed], axis: 1)
                        } else {
                            guard codeIdx < codeTokens.count else { break }
                            guard codeIdx - 1 < model.code_predictor.codec_embedding.count else { break }
                            let prevCode = MLXArray([codeTokens[codeIdx]]).expandedDimensions(axis: 0)
                            codeInput = model.code_predictor.codec_embedding[codeIdx - 1](prevCode)
                        }

                        let (codeLogits, newCodeCache) = model.code_predictor(codeInput, cache: codePredictorCache, generationStep: codeIdx)
                        codePredictorCache = newCodeCache

                        let codeToken = model.sampleToken(logits: codeLogits.asType(.float32), temperature: resolvedDetailTemp)
                        let codeValue = codeToken[0].asType(.int32).item(Int32.self)
                        codeTokens.append(codeValue)
                    }

                    chunkCodes.append(codeTokens)
                    generatedCode0Tokens.append(code0Value)
                    generatedCode0TokensSet.insert(code0Value)
                    codePredictorCache = nil

                    if chunkCodes.count >= chunkSize {
                        continuation.yield(chunkCodes)
                        chunkCodes = []
                        Memory.clearCache()
                    }

                    let textEmbed: MLXArray
                    if trailingIdx < trailingTextHidden.shape[1] {
                        textEmbed = trailingTextHidden[0..., trailingIdx..<(trailingIdx + 1), 0...]
                        trailingIdx += 1
                    } else {
                        textEmbed = ttsPadEmbed
                    }

                    var codecEmbedSum = model.codec_embedding(nextTokenArray)
                    for i in 0..<(numCodeGroups - 1) {
                        guard i + 1 < codeTokens.count else { break }
                        guard i < model.code_predictor.codec_embedding.count else { break }
                        let codeVal = MLXArray([codeTokens[i + 1]]).expandedDimensions(axis: 0)
                        codecEmbedSum = codecEmbedSum + model.code_predictor.codec_embedding[i](codeVal)
                    }
                    eval(codecEmbedSum)

                    inputEmbeds = textEmbed + codecEmbedSum
                    eval(inputEmbeds)

                    let (hStep, cStep) = model.callAsFunction(inputEmbeds, cache: cache, positionOffset: positionOffset)
                    h = hStep
                    cache = cStep
                    logits = model.codec_head.callMatchingDType(h)
                    positionOffset += 1

                    if (step + 1) % 8 == 0 {
                        cache = trimKVCache(cache, maxWindow: maxKVCacheWindow)
                        eval(h, logits)
                        Stream.defaultStream(Device.defaultDevice()).synchronize()
                        Memory.clearCache()
                    }
                }

                if !chunkCodes.isEmpty {
                    continuation.yield(chunkCodes)
                }

                cache = []
                h = MLXArray([])
                logits = MLXArray([])
                Stream.defaultStream(Device.defaultDevice()).synchronize()
                inputEmbeds = MLXArray([])
                Memory.clearCache()

                continuation.finish()
            }
        }
    }
}
