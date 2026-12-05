// swift-tools-version: 5.10
import PackageDescription

let package = Package(
    name: "Qwen3Smoke",
    platforms: [.macOS(.v14)],
    dependencies: [
        .package(url: "https://github.com/ml-explore/mlx-swift", exact: "0.30.3")
    ],
    targets: [
        .executableTarget(
            name: "Qwen3Smoke",
            dependencies: [
                .product(name: "MLX", package: "mlx-swift"),
                .product(name: "MLXNN", package: "mlx-swift"),
                .product(name: "MLXRandom", package: "mlx-swift"),
                .product(name: "MLXFast", package: "mlx-swift")
            ],
            path: "Sources/Qwen3Smoke"
        )
    ]
)
