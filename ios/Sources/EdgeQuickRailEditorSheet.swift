import SwiftUI

/// Native iOS customization sheet for the Home Edge Quick Rail:
/// supports show/hide per slot, up/down & drag-to-reorder, anti-lockout guardrail, and reset to default.
struct EdgeQuickRailEditorSheet: View {
    let palette: QibanThemePalette
    @ObservedObject var store: EdgeQuickRailStore
    @Environment(\.dismiss) private var dismiss
    @State private var guardNotice: String?

    init(palette: QibanThemePalette, store: EdgeQuickRailStore = .shared) {
        self.palette = palette
        self.store = store
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("自由控制侧滑快切栏的显示项与先后顺序。")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(palette.primaryText)
                        Text("「办公」可一键直达内置办公助手私聊主页面；「通讯」保持回到您原本的伴侣/上次会话。为防锁死，至少保留 1 个核心入口（通讯 / 办公 / 设置）。")
                            .font(.footnote)
                            .foregroundStyle(palette.secondaryText)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .padding(.vertical, 4)

                    if let notice = guardNotice {
                        Label(notice, systemImage: "exclamationmark.shield.fill")
                            .font(.footnote.weight(.medium))
                            .foregroundStyle(palette.accent)
                            .padding(.vertical, 2)
                    }
                }

                Section("快切项排序与显示（当前启用 \(store.visibleSlots.count) / \(store.orderedSlots.count)）") {
                    ForEach(Array(store.orderedSlots.enumerated()), id: \.element.id) { index, slot in
                        slotRow(slot: slot, index: index, total: store.orderedSlots.count)
                    }
                    .onMove { source, destination in
                        store.move(fromOffsets: source, toOffset: destination)
                        TapticAudioEngine.shared.play(.tick(slotIndex: 2))
                    }
                }

                Section {
                    Button(role: .destructive) {
                        guardNotice = nil
                        store.resetToDefault()
                        TapticAudioEngine.shared.play(.homeAnchor)
                    } label: {
                        HStack {
                            Spacer()
                            Label("恢复默认顺序与显示", systemImage: "arrow.counterclockwise")
                                .font(.subheadline.weight(.semibold))
                            Spacer()
                        }
                    }
                    .accessibilityIdentifier("edgeRailEditorReset")
                } footer: {
                    Text("也可以随时从主页「外观与交互」设置，或轻点边缘呼吸条后点击快切栏底部的「自定义」重新进入本页面。")
                        .font(.caption)
                }
            }
            .navigationTitle("自定义侧滑快切栏")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    EditButton()
                        .foregroundStyle(palette.accent)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") {
                        TapticAudioEngine.shared.play(.confirm)
                        dismiss()
                    }
                    .foregroundStyle(palette.accent)
                    .accessibilityIdentifier("edgeRailEditorDone")
                }
            }
        }
        .preferredColorScheme(palette.colorScheme)
        .tint(palette.accent)
    }

    @ViewBuilder
    private func slotRow(slot: EdgeQuickRailSlot, index: Int, total: Int) -> some View {
        let visible = store.isVisible(slot)
        let lockHide = visible && !store.canHide(slot)
        HStack(spacing: 12) {
            ZStack {
                Circle()
                    .fill(visible ? palette.accent.opacity(0.18) : palette.surface.opacity(0.45))
                    .frame(width: 34, height: 34)
                Image(systemName: slot.icon)
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(visible ? palette.accent : palette.secondaryText)
            }

            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(slot.title)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(visible ? palette.primaryText : palette.secondaryText)
                    if slot.isCoreEntry {
                        Text("核心")
                            .font(.system(size: 10, weight: .semibold))
                            .padding(.horizontal, 6)
                            .padding(.vertical, 1)
                            .background(palette.accent.opacity(0.16), in: Capsule())
                            .foregroundStyle(palette.accent)
                    }
                }
                Text(slotSubtitle(slot))
                    .font(.caption)
                    .foregroundStyle(palette.secondaryText)
                    .lineLimit(1)
            }

            Spacer(minLength: 4)

            HStack(spacing: 4) {
                Button {
                    if store.moveSlot(slot, offset: -1) {
                        guardNotice = nil
                        TapticAudioEngine.shared.play(.tick(slotIndex: max(1, index)))
                    }
                } label: {
                    Image(systemName: "chevron.up")
                        .font(.system(size: 12, weight: .semibold))
                        .frame(width: 26, height: 26)
                        .background(palette.elevated, in: Circle())
                }
                .buttonStyle(.plain)
                .disabled(index == 0)
                .opacity(index == 0 ? 0.35 : 1.0)
                .accessibilityLabel("上移\(slot.title)")

                Button {
                    if store.moveSlot(slot, offset: 1) {
                        guardNotice = nil
                        TapticAudioEngine.shared.play(.tick(slotIndex: min(6, index + 2)))
                    }
                } label: {
                    Image(systemName: "chevron.down")
                        .font(.system(size: 12, weight: .semibold))
                        .frame(width: 26, height: 26)
                        .background(palette.elevated, in: Circle())
                }
                .buttonStyle(.plain)
                .disabled(index >= total - 1)
                .opacity(index >= total - 1 ? 0.35 : 1.0)
                .accessibilityLabel("下移\(slot.title)")
            }

            Toggle("", isOn: Binding(
                get: { store.isVisible(slot) },
                set: { nextVal in
                    let ok = store.setVisible(slot, nextVal)
                    if ok {
                        guardNotice = nil
                        TapticAudioEngine.shared.play(.tick(slotIndex: 1))
                    } else {
                        guardNotice = "至少保留 1 个核心入口（通讯 / 办公 / 设置），防止无法操作。"
                        TapticAudioEngine.shared.play(.boundary)
                    }
                }
            ))
            .labelsHidden()
            .tint(palette.accent)
            .opacity(lockHide ? 0.55 : 1.0)
            .accessibilityLabel("显示\(slot.title)")
        }
        .padding(.vertical, 2)
        .accessibilityIdentifier("edgeRailRow_\(slot.rawValue)")
    }

    private func slotSubtitle(_ slot: EdgeQuickRailSlot) -> String {
        switch slot {
        case .chat: return "返回伴侣与上次通讯会话"
        case .office: return "直达内置办公助手私聊主页面"
        case .partner: return "切换或导入 3D / 2D 陪伴角色"
        case .stage: return "动作、服饰、舞台采光与桌宠"
        case .ar: return "开启或关闭 3D AR 现实投射"
        case .table: return "进入牌桌休闲模式"
        case .settings: return "打开主页外观、语音与备份设置"
        }
    }
}
