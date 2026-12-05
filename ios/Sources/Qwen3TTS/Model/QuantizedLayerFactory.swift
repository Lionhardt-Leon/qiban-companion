import Foundation
import MLX
import MLXNN

/// Configuration for quantized model loading (runtime settings)
public struct QuantizationSettings: Sendable {
    /// Whether to use quantized layers
    public let enabled: Bool

    /// Bits for quantization (4, 6, or 8)
    public let bits: Int

    /// Group size for quantization
    public let groupSize: Int

    /// Default settings (4-bit quantization enabled)
    public static let quantized4Bit = QuantizationSettings(enabled: true, bits: 4, groupSize: 64)

    /// 6-bit quantization (better quality)
    public static let quantized6Bit = QuantizationSettings(enabled: true, bits: 6, groupSize: 64)

    /// Full precision (no quantization)
    public static let fullPrecision = QuantizationSettings(enabled: false, bits: 4, groupSize: 64)

    public init(enabled: Bool = false, bits: Int = 4, groupSize: Int = 64) {
        self.enabled = enabled
        self.bits = bits
        self.groupSize = groupSize
    }

    /// Create settings from the JSON-loaded QuantizationConfig
    public init(from config: QuantizationConfig?) {
        if let config = config, let bits = config.bits {
            self.enabled = true
            self.bits = bits
            self.groupSize = config.group_size ?? 64
        } else {
            self.enabled = false
            self.bits = 4
            self.groupSize = 64
        }
    }
}

/// Embedding layer backed directly by pre-quantized safetensors (weight, scales, biases).
/// Avoids MLX.quantized() overhead and Module._items reflection cache issues when loading slim 4-bit packs.
nonisolated public final class PreQuantizedEmbedding: Embedding {
    public let groupSize: Int
    public let bits: Int
    public let mode: QuantizationMode
    public let scales: MLXArray
    public let biases: MLXArray?

    public init(
        weight: MLXArray,
        scales: MLXArray,
        biases: MLXArray?,
        groupSize: Int = 64,
        bits: Int = 4,
        mode: QuantizationMode = .affine
    ) {
        self.groupSize = groupSize
        self.bits = bits
        self.mode = mode
        self.scales = scales
        self.biases = biases
        super.init(weight: weight)
    }

    public override func callAsFunction(_ x: MLXArray) -> MLXArray {
        let s = x.shape
        let flat = x.flattened()
        let out = dequantized(
            weight[flat],
            scales: scales[flat],
            biases: biases.map { $0[flat] },
            groupSize: groupSize,
            bits: bits,
            mode: mode
        )
        return out.reshaped(s + [-1])
    }
}

extension Linear {
    /// Invokes Linear / QuantizedLinear with input cast to match weight/scales dtype.
    /// Prevents fatal MLX C++ quantized_matmul dtype mismatch (e.g. float32 vs bfloat16).
    nonisolated func callMatchingDType(_ x: MLXArray) -> MLXArray {
        if let ql = self as? QuantizedLinear {
            let target = ql.scales.dtype
            let input = x.dtype == target ? x : x.asType(target)
            return ql(input)
        }
        let target = self.weight.dtype
        let input = x.dtype == target ? x : x.asType(target)
        return self(input)
    }
}

/// Factory for creating Linear or QuantizedLinear layers based on settings
public enum QuantizedLayerFactory {

    /// Create a Linear or QuantizedLinear layer based on quantization settings.
    /// Uses zero-cost [1, 1] placeholders for pre-quantized weights to avoid wasted RAM before load(weights:).
    public static func linear(
        _ inputDims: Int,
        _ outputDims: Int,
        bias: Bool = true,
        settings: QuantizationSettings
    ) -> Linear {
        if settings.enabled {
            return QuantizedLinear(
                weight: MLXArray.zeros([1, 1], dtype: .uint32),
                bias: bias ? MLXArray.zeros([1], dtype: .bfloat16) : nil,
                scales: MLXArray.zeros([1, 1], dtype: .bfloat16),
                biases: MLXArray.zeros([1, 1], dtype: .bfloat16),
                groupSize: settings.groupSize,
                bits: settings.bits,
                mode: .affine
            )
        } else {
            return Linear(inputDims, outputDims, bias: bias)
        }
    }

    /// Create a Linear layer (convenience for non-quantized)
    public static func linear(
        _ inputDims: Int,
        _ outputDims: Int,
        bias: Bool = true
    ) -> Linear {
        Linear(inputDims, outputDims, bias: bias)
    }
}
