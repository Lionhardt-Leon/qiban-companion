import SwiftUI

struct EdgeQuickRailRowView: View {
    let slot: EdgeQuickRailSlot
    let selected: Bool
    let isLeft: Bool
    let slotHeight: CGFloat
    let palette: QibanThemePalette

    var body: some View {
        let iconDim = min(38, max(28, slotHeight - 12))
        let labelView = Text(slot.title)
            .font(.system(size: 14, weight: selected ? .semibold : .medium))
            .foregroundStyle(selected ? palette.accent : palette.primaryText.opacity(0.68))
            .offset(x: selected ? (isLeft ? 4 : -4) : 0)

        let iconView = ZStack {
            Circle()
                .fill(selected ? palette.accent.opacity(0.22) : palette.surface.opacity(0.45))
                .frame(width: iconDim, height: iconDim)
                .overlay(
                    Circle().stroke(
                        selected ? palette.accent.opacity(0.85) : palette.borderHairline,
                        lineWidth: selected ? 1.5 : 1
                    )
                )
                .shadow(color: selected ? palette.accent.opacity(0.65) : .clear, radius: selected ? 10 : 0)
            Image(systemName: slot.icon)
                .font(.system(size: min(16, iconDim * 0.44), weight: selected ? .semibold : .regular))
                .foregroundStyle(selected ? palette.accent : palette.primaryText.opacity(0.75))
        }
        .scaleEffect(selected ? 1.18 : 1.0)

        HStack(spacing: 10) {
            if isLeft {
                iconView
                labelView
            } else {
                labelView
                iconView
            }
        }
        .padding(.horizontal, 8)
        .animation(.spring(response: 0.22, dampingFraction: 0.80), value: selected)
    }
}

struct EdgeQuickRailCustomizeFooter: View {
    let palette: QibanThemePalette
    let onTap: () -> Void

    var body: some View {
        Divider()
            .overlay(palette.borderHairline)
            .padding(.horizontal, 10)
            .padding(.top, 2)
        Button {
            onTap()
        } label: {
            HStack(spacing: 6) {
                Image(systemName: "slider.horizontal.3")
                    .font(.system(size: 12, weight: .semibold))
                Text("自定义")
                    .font(.system(size: 12, weight: .medium))
            }
            .foregroundStyle(palette.secondaryText)
            .frame(height: 36)
            .padding(.horizontal, 10)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("railSlot_customize")
    }
}
