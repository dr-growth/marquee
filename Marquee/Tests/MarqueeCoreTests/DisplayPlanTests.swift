import CoreGraphics
import Testing
import MarqueeCore

// UUIDs and frames recorded from this Mac: a 16-inch built-in panel and a 49-inch G95SC.
private let builtin = DisplayKey("37D8832A-2D66-02CA-B9F7-8F30A301B230")
private let g95 = DisplayKey("7DBB10A7-A933-4F64-95D3-511BEFF8EC5D")
private let builtinMain = CGRect(x: 0, y: 0, width: 1728, height: 1117)
private let g95BesideBuiltin = CGRect(x: 1728, y: 0, width: 5120, height: 1440)
private let g95Main = CGRect(x: 0, y: 0, width: 5120, height: 1440)

private func screen(_ key: DisplayKey, _ id: UInt32, _ frame: CGRect) -> Screen {
    Screen(key: key, displayID: id, frame: frame)
}

private func live(_ frame: CGRect) -> HostedWindow { HostedWindow(frame: frame, alive: true) }

/// A perfect executor: what the windows look like after the actions run.
private func run(_ plan: DisplayPlan, on windows: [DisplayKey: HostedWindow]) -> [DisplayKey: HostedWindow] {
    guard case .apply(let actions) = plan else { return windows }
    var result = windows
    for action in actions {
        switch action {
        case .remove(let key): result[key] = nil
        case .move(let key, let frame): result[key] = HostedWindow(frame: frame, alive: result[key]!.alive)
        case .create(let key, let frame): result[key] = live(frame)
        case .restart(let key): result[key] = live(result[key]!.frame)
        }
    }
    return result
}

/// Runs a plan, then plans again from the result. A correct plan leaves nothing to do.
private func settles(_ windows: [DisplayKey: HostedWindow], _ screens: [Screen], hidden: Set<DisplayKey> = []) -> Bool {
    let after = run(planWindows(windows: windows, screens: screens, hidden: hidden), on: windows)
    return planWindows(windows: after, screens: screens, hidden: hidden) == .apply([])
}

@Test func launchCreatesAWindowPerScreen() {
    let screens = [screen(builtin, 1, builtinMain), screen(g95, 2, g95BesideBuiltin)]
    #expect(planWindows(windows: [:], screens: screens, hidden: []) == .apply([
        .create(builtin, builtinMain),
        .create(g95, g95BesideBuiltin),
    ]))
}

@Test func lidCloseKeepsTheExternalWindowAndMovesIt() {
    // Closing the lid: the built-in disappears, the G95 becomes main at the origin and gets a new
    // display ID. Its window must move, not be torn down and rebuilt.
    let windows = [builtin: live(builtinMain), g95: live(g95BesideBuiltin)]
    let screens = [screen(g95, 5, g95Main)]
    #expect(planWindows(windows: windows, screens: screens, hidden: []) == .apply([
        .remove(builtin),
        .move(g95, g95Main),
    ]))
    #expect(settles(windows, screens))
}

@Test func lidOpenAddsTheBuiltinAndShiftsTheExternal() {
    let windows = [g95: live(g95Main)]
    let screens = [screen(builtin, 1, builtinMain), screen(g95, 2, g95BesideBuiltin)]
    #expect(planWindows(windows: windows, screens: screens, hidden: []) == .apply([
        .move(g95, g95BesideBuiltin),
        .create(builtin, builtinMain),
    ]))
    #expect(settles(windows, screens))
}

@Test func aNewDisplayIDAloneChangesNothing() {
    let windows = [g95: live(g95Main)]
    #expect(planWindows(windows: windows, screens: [screen(g95, 2, g95Main)], hidden: []) == .apply([]))
    #expect(planWindows(windows: windows, screens: [screen(g95, 9, g95Main)], hidden: []) == .apply([]))
}

@Test func resolutionChangeMovesTheWindow() {
    let scaled = CGRect(x: 0, y: 0, width: 3840, height: 1080)
    let windows = [g95: live(g95Main)]
    let screens = [screen(g95, 2, scaled)]
    #expect(planWindows(windows: windows, screens: screens, hidden: []) == .apply([.move(g95, scaled)]))
    #expect(settles(windows, screens))
}

@Test func rearrangingDisplaysMovesBothWindows() {
    let builtinRight = CGRect(x: 5120, y: 0, width: 1728, height: 1117)
    let windows = [builtin: live(builtinMain), g95: live(g95BesideBuiltin)]
    let screens = [screen(g95, 2, g95Main), screen(builtin, 1, builtinRight)]
    #expect(planWindows(windows: windows, screens: screens, hidden: []) == .apply([
        .move(builtin, builtinRight),
        .move(g95, g95Main),
    ]))
    #expect(settles(windows, screens))
}

@Test func aRepeatedNotificationFindsNothingToDo() {
    let screens = [screen(builtin, 1, builtinMain), screen(g95, 2, g95BesideBuiltin)]
    let once = run(planWindows(windows: [:], screens: screens, hidden: []), on: [:])
    #expect(planWindows(windows: once, screens: screens, hidden: []) == .apply([]))
    #expect(planWindows(windows: once, screens: screens, hidden: []) == .apply([]))
}

@Test func anEmptyScreenListMidTransitionTouchesNothing() {
    let windows = [builtin: live(builtinMain), g95: live(g95BesideBuiltin)]
    #expect(planWindows(windows: windows, screens: [], hidden: []) == .wait)
    #expect(planWindows(windows: [:], screens: [], hidden: []) == .wait)
}

@Test func aSilentPageIsRestarted() {
    let windows = [g95: HostedWindow(frame: g95Main, alive: false)]
    let screens = [screen(g95, 2, g95Main)]
    #expect(planWindows(windows: windows, screens: screens, hidden: []) == .apply([.restart(g95)]))
    #expect(settles(windows, screens))
}

@Test func aSilentPageOnAVanishedScreenIsOnlyRemoved() {
    let windows = [builtin: HostedWindow(frame: builtinMain, alive: false), g95: live(g95Main)]
    #expect(planWindows(windows: windows, screens: [screen(g95, 2, g95Main)], hidden: []) == .apply([.remove(builtin)]))
}

@Test func aMovedSilentPageIsMovedThenRestarted() {
    let windows = [g95: HostedWindow(frame: g95BesideBuiltin, alive: false)]
    #expect(planWindows(windows: windows, screens: [screen(g95, 2, g95Main)], hidden: []) == .apply([
        .move(g95, g95Main),
        .restart(g95),
    ]))
}

@Test func turningAScreenOffRemovesItsWindowAndOnBringsItBack() {
    let screens = [screen(builtin, 1, builtinMain), screen(g95, 2, g95BesideBuiltin)]
    let windows = [builtin: live(builtinMain), g95: live(g95BesideBuiltin)]
    #expect(planWindows(windows: windows, screens: screens, hidden: [builtin]) == .apply([.remove(builtin)]))
    #expect(planWindows(windows: [g95: live(g95BesideBuiltin)], screens: screens, hidden: []) == .apply([
        .create(builtin, builtinMain),
    ]))
}

@Test func pausingHidesEveryScreenWithoutWaiting() {
    // Every screen hidden is a real request to show nothing, unlike an empty screen list.
    let screens = [screen(builtin, 1, builtinMain), screen(g95, 2, g95BesideBuiltin)]
    let windows = [builtin: live(builtinMain), g95: live(g95BesideBuiltin)]
    #expect(planWindows(windows: windows, screens: screens, hidden: [builtin, g95]) == .apply([
        .remove(builtin),
        .remove(g95),
    ]))
    #expect(settles(windows, screens, hidden: [builtin, g95]))
}
