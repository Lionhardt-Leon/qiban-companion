import SwiftUI
import SceneKit
import simd

@MainActor final class CompanionStage: ObservableObject {
    @Published private(set) var scene: SCNScene?
    @Published private(set) var name = "我的伙伴"
    @Published private(set) var loading = false
    @Published private(set) var error: String?
    @Published private(set) var backgrounds: [String: UIImage] = [:]
    @Published private(set) var actions: [CharacterAction] = []
    @Published private(set) var activeAction: String?
    private var speechMouth:Float=0
    func setSpeechLevel(_ value:Float){speechMouth=value.isFinite ? min(1,max(0,value)):0}
    @Published private(set) var touchStatus: String?
    @Published private(set) var supportsProcedural = false
    private var supportsClosedEyes = false
    private var eyesClosed = false
    private var currentBlink:Float = 0
    private var hands:Set<String> = [],releasingHands:Set<String> = []
    private var handWeight:Float = 0
    private var bodyToken = 10000
    private var bodyYaw:Double = 0,targetBodyYaw:Double = 0
    private var lastBodyResult = "尚无动作回执"
    private weak var snapshotView:SCNView?
    var bodyActions:[String] {
        guard scene != nil else{return []}
        return ["turn_left","turn_right","turn_back","face_front"] + (supportsProcedural ? ["raise_left_hand","raise_right_hand","raise_both_hands","lower_hands"]:[]) + (supportsClosedEyes ? ["close_eyes","open_eyes"]:[])
    }
    var dialogueActions: [String] { actions.map(\.id) + bodyActions + (supportsProcedural ? ["procedural"] + BodyGesture.ids : []) }
    var bodyState:BodyState {
        let yaw = (presentation.yaw+bodyYaw).truncatingRemainder(dividingBy:360)
        var measured:[String] = []
        if let skeleton = loaded?.skeleton {
            for (key,label) in [("leftHand","左手"),("rightHand","右手")] {
                guard let limb = skeleton.rig.limbs[key],skeleton.posedWorld.indices.contains(limb.end) else {continue}
                let a = skeleton.posedWorld[limb.upper].columns.3,b = skeleton.posedWorld[limb.middle].columns.3,c = skeleton.posedWorld[limb.end].columns.3
                let length = simd_distance(a,b)+simd_distance(b,c)
                if c.y>a.y+length*0.25 {measured.append(label)}
            }
        }
        return BodyState(outfit:"当前导入模型的服饰，没有经过图像确认",eyes:supportsClosedEyes ? (currentBlink>0.95 ? "已闭合":currentBlink<0.1 ? "睁开":"半闭或眨眼"):"没有确认闭眼形态",
            hands:measured.isEmpty ? (hands.isEmpty ? "未测到举手":"正在抬手或受关节限制"):measured.joined(separator:"、")+"实际抬起",
            facing:abs(bodyYaw-targetBodyYaw)>2 ? "正在转身":abs(abs(yaw)-180)<3 ? "背向镜头":abs(yaw)<3 ? "面向镜头":"转向\(Int(yaw))度",lastResult:lastBodyResult)
    }
    func attachSnapshotView(_ view:SCNView){snapshotView = view;applyHardwareBudget()}
    func applyHardwareBudget(fps: Int? = nil) {
        snapshotView?.preferredFramesPerSecond = fps ?? StageThermalPolicy.currentDecision().sceneKitFPS
    }
    func sceneKitSnapshot() -> [String:Any] {
        [
            "mounted": snapshotView != nil,
            "active": playback != nil,
            "contentScaleFactor": Double(snapshotView?.contentScaleFactor ?? UIScreen.main.scale),
            "preferredFramesPerSecond": snapshotView?.preferredFramesPerSecond ?? AppleHardwareBudget.frameRate,
            "modelName": name
        ]
    }
    func portrait() throws -> CameraFrame {
        guard let view = snapshotView,let data = view.snapshot().jpegData(compressionQuality:0.7) else {throw CompanionError.message("模型画面尚未就绪。")}
        return try ChatImage.prepare(data,source:.selfPortrait)
    }
    @discardableResult func executeBody(_ command:BodyCommand,automatic:Bool = false)->Bool {
        guard bodyActions.contains(command.rawValue) else {return false}
        if !automatic {interactionRevision += 1}
        switch command {
        case .raiseLeft:hands.insert("左手")
        case .raiseRight:hands.insert("右手")
        case .raiseBoth:hands = ["左手","右手"]
        case .lower:releasingHands = hands;hands = []
        case .closeEyes:eyesClosed = true
        case .openEyes:eyesClosed = false
        case .turnLeft:targetBodyYaw += 90
        case .turnRight:targetBodyYaw -= 90
        case .turnBack:targetBodyYaw = 180-presentation.yaw
        case .front:targetBodyYaw = -presentation.yaw
        case .raiseLeftLeg,.raiseRightLeg,.spreadLegs,.lowerLegs:return false
        }
        if [.raiseLeft,.raiseRight,.raiseBoth,.lower].contains(command) {bodyToken += 1;procedural.cancel(now:ProcessInfo.processInfo.systemUptime);director.cancel(now:ProcessInfo.processInfo.systemUptime)}
        lastBodyResult = "播放器已应用："+command.label;return true
    }
    private(set) var interactionRevision = 0
    private var director = ActionDirector()
    private var procedural = ProceduralDirector()
    private var dynamicsSettings = EmbodimentPreferences.dynamics()
    private var gazeTarget:SIMD3<Float>?
    private var gazeUntil:TimeInterval=0
    private var touchGazeUntil:TimeInterval=0
    func gaze(x:CGFloat,y:CGFloat,touch:Bool=false) {
        let now=ProcessInfo.processInfo.systemUptime
        if !touch,now<touchGazeUntil{return};if touch{touchGazeUntil=now+1.6}
        guard let scene=scene,let camera=scene.rootNode.childNodes.first(where:{$0.camera != nil}),let model=scene.rootNode.childNodes.first(where:{$0.camera == nil}) else{return}
        let point=camera.convertPosition(SCNVector3(Float(max(-1,min(1,x)))*displayHeight*0.15,Float(max(-1,min(1,y)))*displayHeight*0.15,0),to:model)
        gazeTarget=SIMD3(point.x,point.y,point.z);gazeUntil=now+1.6
    }
    private var elapsed = 0.0
    private var lastTouchTime = -10.0
    private var loaded: LoadedCharacter?
    private var stamp: Date?
    private var playback: Task<Void, Never>?
    private var displayBase = matrix_identity_float4x4
    private var displayCenter = SIMD3<Float>.zero
    private var displayHeight:Float = 1
    private var presentation = ScenePresentation.load()
    func setPresentation(_ value:ScenePresentation) {
        presentation = value.validated()
        applyBodyPresentation()
    }
    private func applyBodyPresentation(){var value = presentation;value.yaw = ((value.yaw+bodyYaw+180).truncatingRemainder(dividingBy:360)+360).truncatingRemainder(dividingBy:360)-180;scene?.rootNode.childNodes.first(where:{$0.camera == nil})?.simdTransform = value.transform(base:displayBase,center:displayCenter,height:displayHeight)}

    private var loadGeneration = UUID()
    private var pendingDecode: Task<LoadedCharacter, Error>?
    private var decodeOwner: UUID?
    private let cancelBag = TaskCancelBag()

    private let library: CharacterLibrary
    private let decodeCharacter: @Sendable (URL) throws -> LoadedCharacter

    init(library: CharacterLibrary = CharacterLibrary(),
         decode: @escaping @Sendable (URL) throws -> LoadedCharacter = { try CharacterLoader.load(url:$0) }) {
        self.library = library
        self.decodeCharacter = decode
    }

    deinit {
        cancelBag.cancelAll()
    }

    @discardableResult func resume() -> Task<Void,Never>? {
        let library = self.library, decodeCharacter = self.decodeCharacter
        guard library.hasCurrent, !loading else { return nil }
        let modified = try? library.currentURL.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate
        if scene != nil, modified == stamp { start(); return nil }
        stop()
        loading = true; error = nil
        let ticket = loadGeneration
        let previous = pendingDecode
        let decode = Task.detached(priority: .userInitiated) {
            if let previous { _ = await previous.result }
            try Task.checkCancellation()
            return try decodeCharacter(library.currentURL)
        }
        pendingDecode = decode
        decodeOwner = ticket
        cancelBag.set("decode") { decode.cancel() }
        return Task {
            defer {
                if decodeOwner == ticket {
                    pendingDecode = nil
                    decodeOwner = nil
                }
                if ticket == loadGeneration { loading = false }
            }
            do {
                let result = try await decode.value
                guard ticket == loadGeneration else { return }
                let cameras = result.scene.rootNode.childNodes.filter { $0.camera != nil }
                if let camera = cameras.first, let model = result.scene.rootNode.childNodes.first(where: { $0.camera == nil }) {
                    let bounds = model.boundingBox
                    let height = max(bounds.max.y - bounds.min.y, 0.1)
                    camera.camera?.usesOrthographicProjection = true
                    camera.camera?.orthographicScale = Double(height) * 0.43
                    camera.position.y = height * 0.17
                    displayBase = model.simdTransform
                    displayCenter = SIMD3((bounds.min.x+bounds.max.x)/2,(bounds.min.y+bounds.max.y)/2,(bounds.min.z+bounds.max.z)/2)
                    displayHeight = height
                }
                result.scene.background.contents = UIColor.clear
                var images: [String: UIImage] = [:]
                for (key, value) in result.package?.backgrounds ?? [:] {
                    guard let data = Data(base64Encoded: value), data.count <= 15_000_000,
                          let image = UIImage(data: data), image.size.width <= 8192, image.size.height <= 8192 else {
                        throw CompanionError.message("场景背景无效。")
                    }
                    images[key] = image
                }
                loaded = result; scene = result.scene; backgrounds = images; stamp = modified
                actions = result.package?.actions ?? []
                supportsProcedural = result.skeleton?.rig.limbs.count == 4
                let morphs = Set(result.package?.parts.flatMap{($0.skin?.morphs ?? $0.morphs ?? []).map(\.name)} ?? [])
                supportsClosedEyes = morphs.contains("Face.eyeBlinkLeft") && morphs.contains("Face.eyeBlinkRight")
                StageLighting.install(result.scene,settings: EmbodimentPreferences.lighting())
                name = result.name.contains("Yuki") ? "Yuki" : result.name
                setPresentation(presentation)
                start()
            } catch {
                if ticket == loadGeneration { self.error = error.localizedDescription }
            }
        }
    }

    func start() {
        guard playback == nil, let loaded = loaded else { return }
        dynamicsSettings = EmbodimentPreferences.dynamics()
        StageLighting.update(loaded.scene,settings: EmbodimentPreferences.lighting())
        loaded.skeleton?.resetDynamics()
        elapsed = 0; lastTouchTime = -10
        let task = Task { [weak self] in
            let start = ProcessInfo.processInfo.systemUptime
            var deadline = start
            var previous = start
            do {
                while !Task.isCancelled {
                    let interval: Double? = try {
                        guard let self else { return nil }
                        let elapsed = ProcessInfo.processInfo.systemUptime - start
                        self.elapsed = elapsed
                        let now = ProcessInfo.processInfo.systemUptime
                        let delta = now - previous
                        previous = now
                        let blinkPhase = elapsed.truncatingRemainder(dividingBy: 4.2)
                        let blink: Float = self.eyesClosed ? 1 : Float(max(0, 1 - abs(blinkPhase - 4) / 0.09))
                        self.currentBlink = blink
                        let action = self.director.sample(now: ProcessInfo.processInfo.systemUptime)
                        var freeMotion = self.procedural.sample(now: now)
                        self.handWeight += ((self.hands.isEmpty ? 0:1)-self.handWeight)*Float(1-exp(-9*min(0.06,delta)))
                        if self.handWeight>0.001 {
                            let mask = self.hands.isEmpty ? self.releasingHands:self.hands
                            freeMotion = ProceduralSample(token:self.bodyToken,pose:.init(time:0,leftHand:mask.contains("左手") ? [-0.2,1.45,0.2]:nil,rightHand:mask.contains("右手") ? [0.2,1.45,0.2]:nil),enter:self.handWeight,exit:0)
                        }
                        self.bodyYaw += (self.targetBodyYaw - self.bodyYaw) * (1 - exp(-9 * min(0.06, delta)))
                        self.applyBodyPresentation()
                        if action == nil, freeMotion == nil, self.activeAction != nil { self.activeAction = nil }
                        if elapsed - self.lastTouchTime > 3, self.touchStatus != nil { self.touchStatus = nil }
                        if let skeleton = loaded.skeleton {
                            try skeleton.apply(sample: skeleton.motion.sample(at: elapsed), blink: blink, mouth: self.speechMouth, smile: freeMotion?.pose.smile ?? 0, gazeTarget:now<self.gazeUntil ? self.gazeTarget:nil,action: action,
                                embodiment: EmbodimentFrame(elapsed: elapsed, delta: delta, settings: self.dynamicsSettings, procedural: freeMotion))
                        } else if let package = loaded.package {
                            try package.applyExpression(to: loaded.scene, blink: blink, mouth: self.speechMouth, smile: freeMotion?.pose.smile ?? 0)
                        }
                        let baseFPS = loaded.skeleton?.usesGPUSkinning == true ? 60.0 : 30.0
                        let viewFPS = self.snapshotView?.preferredFramesPerSecond ?? 0
                        return 1.0 / max(1.0, viewFPS > 0 ? min(baseFPS, Double(viewFPS)) : baseFPS)
                    }()
                    guard let interval else { break }
                    deadline = max(deadline + interval, ProcessInfo.processInfo.systemUptime)
                    let delay = max(0.001, deadline - ProcessInfo.processInfo.systemUptime)
                    try await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000))
                }
            } catch is CancellationError { }
            catch { self?.error = error.localizedDescription }
        }
        playback = task
        cancelBag.set("playback") { task.cancel() }
    }
    func playAction(_ id: String, automatic: Bool = false) {
        guard let action = actions.first(where: { $0.id == id }), loaded?.skeleton != nil else { return }
        releasingHands = hands;hands = []
        if !automatic { interactionRevision += 1 }
        procedural.cancel(now: ProcessInfo.processInfo.systemUptime)
        director.play(id: id, duration: action.duration, now: ProcessInfo.processInfo.systemUptime)
        activeAction = action.name
    }
    func stopAction() {
        interactionRevision += 1;activeAction = nil
        releasingHands = hands;hands = [];eyesClosed = false;targetBodyYaw = 0
        director.cancel(now: ProcessInfo.processInfo.systemUptime); procedural.cancel(now: ProcessInfo.processInfo.systemUptime)
    }
    func performDialogueAction(_ id: String, motion: MotionPlan? = nil) {
        if let plan=BodyGesture.plan(id),supportsProcedural {performDialogueAction("procedural",motion:plan);return}
        if let command = BodyCommand(rawValue:id) {_ = executeBody(command,automatic:true)}
        else if id == "stop" { stopAction();hands = [];eyesClosed = false;targetBodyYaw = 0 }
        else if id == "procedural", supportsProcedural, let motion = motion {
            releasingHands = hands;hands = []
            do {
                try procedural.play(motion,now:ProcessInfo.processInfo.systemUptime)
                director.cancel(now:ProcessInfo.processInfo.systemUptime); activeAction = "自由骨骼动作"
            } catch { self.error = error.localizedDescription }
        }
        else { playAction(id, automatic: true) }
    }
    func performManualGesture(_ id:String){
        guard supportsProcedural,BodyGesture.plan(id) != nil else{return}
        interactionRevision += 1;performDialogueAction(id)
    }
    func demoMotion() {
        guard supportsProcedural else { return }
        interactionRevision += 1
        let plan = MotionPlan(duration:4,poses:[.init(time:0,leftHand:[0,0,0]),
            .init(time:1.5,leftHand:[-0.3,0.85,0.35],head:[0,0,8]),.init(time:4,leftHand:[0,0,0],head:[0,0,0])])
        performDialogueAction("procedural",motion:plan)
    }
    func touch(in view: SCNView, point: CGPoint, kind: String) -> CharacterTouch? {
        guard elapsed - lastTouchTime > 0.08, let skeleton = loaded?.skeleton, !skeleton.posedWorld.isEmpty,
              let model = scene?.rootNode.childNodes.first(where: { $0.camera == nil }) else { return nil }
        let regions = CharacterTouchResolver.regions(rig:skeleton.rig,world:skeleton.posedWorld)
        let hit = CharacterTouchResolver.resolve(point:point,regions:regions) { source in
            view.projectPoint(model.convertPosition(SCNVector3(-source.x,source.y,source.z),to:nil))
        }
        guard let hit = hit else { return nil }
        interactionRevision += 1; lastTouchTime = elapsed
        touchStatus = "\(kind)了\(hit.label)"
        skeleton.receiveTouch(region:hit.id,elapsed:elapsed)
        if UserDefaults.standard.object(forKey:"touchHaptics") as? Bool ?? true { UIImpactFeedbackGenerator(style:.light).impactOccurred() }
        return CharacterTouch(region:hit.id,label:hit.label,kind:kind)
    }
    func stop() {
        guard loading || playback != nil || pendingDecode != nil || activeAction != nil || touchStatus != nil || !hands.isEmpty || !releasingHands.isEmpty || eyesClosed || bodyYaw != 0 || targetBodyYaw != 0 else { return }
        loadGeneration = UUID()
        cancelBag.cancelAll()
        pendingDecode?.cancel()
        loading = false
        interactionRevision += 1; playback?.cancel(); playback = nil; director = ActionDirector()
        procedural = ProceduralDirector(); activeAction = nil; touchStatus = nil
        hands = [];releasingHands = [];handWeight = 0;eyesClosed = false;bodyYaw = 0;targetBodyYaw = 0;applyBodyPresentation()
    }
}

struct ImmersiveCharacterView: UIViewRepresentable {
    let scene: SCNScene
    let backgroundImage: UIImage?
    let showBackground: Bool
    var onTouch: ((SCNView, CGPoint, String) -> Void)? = nil
    var onEdit: ((String,CGPoint,CGSize) -> Void)? = nil
    var onView:((SCNView)->Void)? = nil
    func makeCoordinator() -> Coordinator { Coordinator(onTouch:onTouch,onEdit:onEdit) }
    final class Coordinator: NSObject {
        var onTouch: ((SCNView,CGPoint,String) -> Void)?
        var onEdit: ((String,CGPoint,CGSize) -> Void)?
        init(onTouch: ((SCNView,CGPoint,String) -> Void)?,onEdit:((String,CGPoint,CGSize)->Void)?) { self.onTouch = onTouch;self.onEdit = onEdit }
        @objc func tap(_ gesture: UITapGestureRecognizer) {
            guard let view = gesture.view as? SCNView else { return }
            onTouch?(view,gesture.location(in:view),"轻触")
        }
        @objc func stroke(_ gesture: UIPanGestureRecognizer) {
            guard let view = gesture.view as? SCNView else { return }
            if let edit = onEdit,gesture.state == .changed {
                edit("drag",gesture.translation(in:view),view.bounds.size);gesture.setTranslation(.zero,in:view);return
            }
            guard onEdit == nil,gesture.state == .ended else { return }
            let movement = gesture.translation(in:view)
            guard hypot(movement.x,movement.y) > 12 else { return }
            onTouch?(view,gesture.location(in:view),"轻抚")
        }
        @objc func pinch(_ gesture:UIPinchGestureRecognizer) {
            if let view = gesture.view,gesture.state == .changed { onEdit?("pinch",CGPoint(x:gesture.scale,y:0),view.bounds.size);gesture.scale = 1 }
        }
    }
    func makeUIView(context: Context) -> SCNView {
        let view = CompanionSceneView(frame:.zero,options:[SCNView.Option.preferredRenderingAPI.rawValue:SCNRenderingAPI.metal.rawValue])
        view.preferredFramesPerSecond = AppleHardwareBudget.frameRate
        onView?(view)
        view.backgroundColor = .clear
        view.isOpaque = false
        view.antialiasingMode = .multisampling4X
        view.autoenablesDefaultLighting = true
        view.scene = scene
        view.pointOfView = scene.rootNode.childNodes.first { $0.camera != nil }
        view.companionBackground = showBackground ? backgroundImage : nil
        view.showCompanionBackground = showBackground
        let tap = UITapGestureRecognizer(target:context.coordinator,action:#selector(Coordinator.tap(_:)))
        let pan = UIPanGestureRecognizer(target:context.coordinator,action:#selector(Coordinator.stroke(_:)))
        tap.require(toFail:pan)
        view.addGestureRecognizer(tap); view.addGestureRecognizer(pan)
        view.addGestureRecognizer(UIPinchGestureRecognizer(target:context.coordinator,action:#selector(Coordinator.pinch(_:))))
        return view
    }
    func updateUIView(_ view: SCNView, context: Context) {
        context.coordinator.onTouch = onTouch
        context.coordinator.onEdit = onEdit
        if view.scene !== scene {
            view.scene = scene
            view.pointOfView = scene.rootNode.childNodes.first { $0.camera != nil }
        }
        if let view = view as? CompanionSceneView {
            view.companionBackground = showBackground ? backgroundImage : nil
            view.showCompanionBackground = showBackground
        }
    }
}

/// Render the background in the same surface as the character. SceneKit may clear
/// its drawable opaquely even when the containing UIView is transparent.
private final class CompanionSceneView: SCNView {
    var companionBackground: UIImage? { didSet { updateBackground() } }
    var showCompanionBackground = true { didSet { updateBackground() } }
    override func layoutSubviews() {
        super.layoutSubviews()
        updateBackground()
    }
    private func updateBackground() {
        guard let background = scene?.background else { return }
        background.contentsTransform = SCNMatrix4Identity
        guard showCompanionBackground, let image = companionBackground else {
            background.contents = showCompanionBackground ? UIColor(red: 0.16, green: 0.12, blue: 0.2, alpha: 1) : UIColor.black
            return
        }
        background.contents = image
        let size = bounds.size
        guard size.width > 0, size.height > 0 else { return }
        let imageAspect = image.size.width / image.size.height
        let viewAspect = size.width / size.height
        var transform = SCNMatrix4Identity
        if imageAspect > viewAspect {
            transform.m11 = Float(viewAspect / imageAspect)
            transform.m41 = (1 - transform.m11) / 2
        } else {
            transform.m22 = Float(imageAspect / viewAspect)
            transform.m42 = (1 - transform.m22) / 2
        }
        background.contentsTransform = transform
    }
}
