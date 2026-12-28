import Foundation

struct StoryTransfer {
    static let limit = 50_000_000
    private var expected = 0
    private var bytes = Data()

    mutating func append(_ message: [String: Any]) -> Bool {
        guard let size = message["size"] as? Int, (1...Self.limit).contains(size),
              let offset = message["offset"] as? Int,
              let encoded = message["data"] as? String, encoded.utf8.count <= 524288,
              let part = Data(base64Encoded: encoded), !part.isEmpty else { return false }
        if offset == 0 {
            bytes = Data()
            expected = size
        }
        guard expected == size, offset == bytes.count, part.count <= size - offset else { return false }
        bytes.append(part)
        return true
    }

    mutating func finish(size: Int) -> Data? {
        defer { self = StoryTransfer() }
        guard size == expected, bytes.count == size, size >= 12,
              bytes[4..<8] == Data("ftyp".utf8) else { return nil }
        return bytes
    }

    static func destination(_ appID: String) -> URL? {
        guard !appID.isEmpty, appID.utf8.allSatisfy({ (48...57).contains($0) }) else { return nil }
        return URL(string: "instagram-stories://share?source_application=\(appID)")
    }
}
