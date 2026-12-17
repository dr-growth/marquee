import os

/// Every Marquee process logs under one subsystem, so one command shows the whole story:
/// `log stream --predicate 'subsystem == "com.davidronen.marquee"'`
public enum Log {
    public static let subsystem = "com.davidronen.marquee"
    public static func logger(_ category: String) -> Logger {
        Logger(subsystem: subsystem, category: category)
    }
}
