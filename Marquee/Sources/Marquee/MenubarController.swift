import AppKit

// Owns the NSStatusItem in the menubar.
// Click → popover with text-field for customization and a Quit menu.

final class MenubarController: NSObject {
    private let textConfig: TextConfig
    private weak var wallpaperController: WallpaperWindowController?
    private var statusItem: NSStatusItem?
    private var popover: NSPopover?

    init(textConfig: TextConfig, wallpaperController: WallpaperWindowController) {
        self.textConfig = textConfig
        self.wallpaperController = wallpaperController
        super.init()
    }

    func install() {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let button = item.button {
            button.title = "▌▌"
            button.toolTip = "Marquee"
            button.target = self
            button.action = #selector(togglePopover(_:))
        }
        self.statusItem = item

        let pop = NSPopover()
        pop.behavior = .transient
        pop.contentViewController = MenubarPopoverViewController(
            textConfig: textConfig,
            onTextChange: { [weak self] newText in
                self?.textConfig.setText(newText)
            },
            onQuit: {
                NSApp.terminate(nil)
            }
        )
        self.popover = pop
    }

    @objc private func togglePopover(_ sender: Any?) {
        guard let button = statusItem?.button, let popover = popover else { return }
        if popover.isShown {
            popover.performClose(sender)
        } else {
            popover.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
        }
    }
}

// MARK: - Popover view controller

final class MenubarPopoverViewController: NSViewController {
    private let textConfig: TextConfig
    private let onTextChange: (String) -> Void
    private let onQuit: () -> Void
    private var textField: NSTextField?

    init(textConfig: TextConfig, onTextChange: @escaping (String) -> Void, onQuit: @escaping () -> Void) {
        self.textConfig = textConfig
        self.onTextChange = onTextChange
        self.onQuit = onQuit
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) unavailable")
    }

    override func loadView() {
        let container = NSView(frame: NSRect(x: 0, y: 0, width: 360, height: 160))

        let label = NSTextField(labelWithString: "Your marquee text:")
        label.frame = NSRect(x: 16, y: 120, width: 328, height: 20)
        label.font = NSFont.systemFont(ofSize: 13, weight: .semibold)

        let field = NSTextField(frame: NSRect(x: 16, y: 80, width: 328, height: 28))
        field.stringValue = textConfig.text
        field.placeholderString = "HI WORLD I'M DAVID'S MAC"
        field.font = NSFont.monospacedSystemFont(ofSize: 13, weight: .regular)
        field.target = self
        field.action = #selector(commitText(_:))
        field.delegate = self
        self.textField = field

        let helpLabel = NSTextField(labelWithString: "Press Return to apply. Wallpaper updates live; lock screen within 60 s.")
        helpLabel.frame = NSRect(x: 16, y: 52, width: 328, height: 20)
        helpLabel.font = NSFont.systemFont(ofSize: 11)
        helpLabel.textColor = .secondaryLabelColor

        let quitButton = NSButton(title: "Quit Marquee", target: self, action: #selector(quitTapped(_:)))
        quitButton.frame = NSRect(x: 240, y: 12, width: 104, height: 28)
        quitButton.bezelStyle = .rounded

        container.addSubview(label)
        container.addSubview(field)
        container.addSubview(helpLabel)
        container.addSubview(quitButton)

        self.view = container
    }

    @objc private func commitText(_ sender: NSTextField) {
        onTextChange(sender.stringValue)
    }

    @objc private func quitTapped(_ sender: Any?) {
        onQuit()
    }
}

extension MenubarPopoverViewController: NSTextFieldDelegate {
    func controlTextDidEndEditing(_ obj: Notification) {
        guard let field = obj.object as? NSTextField, field === textField else { return }
        onTextChange(field.stringValue)
    }
}
