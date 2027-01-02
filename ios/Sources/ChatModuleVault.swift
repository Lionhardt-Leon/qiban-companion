import Foundation
import Security
import CryptoKit

enum ChatModuleVault {
    private struct Secret:Codable {let base:String;let value:String}
    private static let prefix="qiban-vault:"
    private static let defaultManagedBase="https://qiban.app/v1"
    private static let serperCanonicalBase="https://google.serper.dev"
    private static let safeNonSecretHeaders:Set<String>=["content-type","accept","accept-language","user-agent","cache-control"]
    static let protectedKeys:Set<String>=[
        "fritia-settings","fritia_archive_sync","fritia_mcp_tool_config",
        "fritia_settings","fritia_archive_config","fritia_mcp_config","fritia_tool_config",
        "fritia_qiban_group_tts_v1","fritia_qiban_group_pool_v1"
    ]
    static let exportExcludedKeys:Set<String>=["fritia_qiban_group_pool_v1","fritia_qiban_group_tts_v1","fritia_qiban_native_archive"]
    static func isExcludedFromExport(_ key:String) -> Bool { exportExcludedKeys.contains(key) }
    static func sanitizeStorageForExport(_ storage:[String:String]) throws -> [String:String] {
        let fallbackBase=resolveDefaultBase(from:storage)
        var out:[String:String]=[:]
        for (key,value) in storage {
            guard !isExcludedFromExport(key) else { continue }
            out[key]=try protect(value,key:key,defaultBase:fallbackBase)
        }
        return out
    }
    static func resolveDefaultBase(from storage:[String:String]) -> String {
        for key in ["fritia_settings","fritia-settings"] {
            guard let raw=storage[key],!raw.isEmpty,
                  let obj=(try? JSONSerialization.jsonObject(with:Data(raw.utf8))) as? [String:Any] else { continue }
            if let list=obj["chatProviders"] as? [[String:Any]],!list.isEmpty {
                let defId=(obj["defaultChatProviderId"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
                let chosen=list.first{($0["id"] as? String)==defId} ?? list.first
                if let url=(chosen?["baseUrl"] as? String)?.trimmingCharacters(in:.whitespacesAndNewlines),
                   normalizedOriginAndPath(url) != nil { return url }
            }
            if let url=(obj["baseUrl"] as? String)?.trimmingCharacters(in:.whitespacesAndNewlines),
               normalizedOriginAndPath(url) != nil { return url }
        }
        return defaultManagedBase
    }
    private static func splitPipeLine(_ line:String,allowComma:Bool) -> [String] {
        let seps:Set<Character>=allowComma ? ["|","｜",",","，"] : ["|","｜"]
        return line.split(omittingEmptySubsequences:false,whereSeparator:{seps.contains($0)})
            .map{String($0).trimmingCharacters(in:.whitespaces)}
    }
    private static func isHttpURL(_ raw:String) -> Bool {
        let lower=raw.lowercased()
        return lower.hasPrefix("http://") || lower.hasPrefix("https://")
    }
    private static func protectExtraTtsEndpointsText(_ raw:String,store:((String,Data) throws -> Void)?=nil) throws -> String {
        let lines=raw.components(separatedBy:.newlines)
        var out:[String]=[]
        out.reserveCapacity(lines.count)
        for rawLine in lines {
            let trimmed=rawLine.trimmingCharacters(in:.whitespacesAndNewlines)
            if trimmed.isEmpty || trimmed.hasPrefix("#") || trimmed.hasPrefix("//") { out.append(rawLine); continue }
            var parts=splitPipeLine(trimmed,allowComma:false)
            if parts.count>=2 {
                let url=parts[0].trimmingCharacters(in:CharacterSet(charactersIn:"/"))
                let secret=parts[1]
                if !secret.isEmpty {
                    parts[1]=try token(secret,base:url,store:store)
                }
                out.append(parts.joined(separator:" | "))
            } else if trimmed.range(of:#"(?:sk-|rk-|AIza|Bearer\s)"#,options:.regularExpression) != nil {
                throw CompanionError.message("保存通讯凭据需要有效的服务地址。")
            } else {
                out.append(rawLine)
            }
        }
        return out.joined(separator:"\n")
    }
    private static func protectExtraKeysText(_ raw:String,defaultBase:String,store:((String,Data) throws -> Void)?=nil) throws -> String {
        let fallback=normalizedOriginAndPath(defaultBase) != nil ? defaultBase : defaultManagedBase
        let lines=raw.components(separatedBy:.newlines)
        var out:[String]=[]
        out.reserveCapacity(lines.count)
        for rawLine in lines {
            let trimmed=rawLine.trimmingCharacters(in:.whitespacesAndNewlines)
            if trimmed.isEmpty || trimmed.hasPrefix("#") || trimmed.hasPrefix("//") { out.append(rawLine); continue }
            var parts=splitPipeLine(trimmed,allowComma:true)
            let rawKey=parts.first ?? ""
            if rawKey.isEmpty { out.append(rawLine); continue }
            let rawUrl=parts.count>=2 ? parts[1].trimmingCharacters(in:CharacterSet(charactersIn:"/")) : ""
            let lineBase=isHttpURL(rawUrl) ? rawUrl : fallback
            parts[0]=try token(rawKey,base:lineBase,store:store)
            out.append(parts.joined(separator:" | "))
        }
        return out.joined(separator:"\n")
    }
    static func detectPlaintextSecrets(in storage:[String:String]) -> [String] {
        var leaked:[String]=[]
        for key in protectedKeys.sorted() {
            guard let raw=storage[key],!raw.isEmpty else { continue }
            if hasPlaintextSecret(raw,key:key) { leaked.append(key) }
        }
        return leaked
    }
    static func hasPlaintextSecret(_ raw:String,key:String) -> Bool {
        guard !raw.isEmpty else { return false }
        guard let obj=try? JSONSerialization.jsonObject(with:Data(raw.utf8)) else {
            return raw.range(of:#"\b(?:sk-[A-Za-z0-9._-]{6,}|rk-[A-Za-z0-9._-]{8,}|AIza[0-9A-Za-z_-]{20,})\b"#,options:.regularExpression) != nil
        }
        func scan(_ node:Any,inHeaders:Bool=false) -> Bool {
            if let list=node as? [Any] { return list.contains{scan($0,inHeaders:inHeaders)} }
            guard let dict=node as? [String:Any] else { return false }
            let url=firstNonEmptyURL(dict) ?? ""
            for (name,item) in dict {
                let lower=name.lowercased()
                if lower=="extrattsendpointstext",let text=item as? String {
                    for line in text.components(separatedBy:.newlines) {
                        let t=line.trimmingCharacters(in:.whitespacesAndNewlines)
                        if t.isEmpty || t.hasPrefix("#") || t.hasPrefix("//") { continue }
                        let parts=splitPipeLine(t,allowComma:false)
                        if parts.count>=2 {
                            if !parts[1].isEmpty,!parts[1].hasPrefix(prefix) { return true }
                        } else if t.range(of:#"(?:sk-|rk-|AIza|Bearer\s)"#,options:.regularExpression) != nil {
                            return true
                        }
                    }
                } else if lower=="extrakeystext",let text=item as? String {
                    for line in text.components(separatedBy:.newlines) {
                        let t=line.trimmingCharacters(in:.whitespacesAndNewlines)
                        if t.isEmpty || t.hasPrefix("#") || t.hasPrefix("//") { continue }
                        let parts=splitPipeLine(t,allowComma:true)
                        if let first=parts.first,!first.isEmpty,!first.hasPrefix(prefix),first != "qiban-app-managed" { return true }
                    }
                } else if lower=="serperapikey" || lower=="serper_api_key",let secret=item as? String {
                    let s=secret.trimmingCharacters(in:.whitespacesAndNewlines)
                    if !s.isEmpty,!s.hasPrefix(prefix) { return true }
                } else if ((inHeaders && !safeNonSecretHeaders.contains(lower)) || ["apikey","api_key","password","webdavpassword","authorization","api-key","x-api-key"].contains(lower)),let secret=item as? String {
                    let s=secret.trimmingCharacters(in:.whitespacesAndNewlines)
                    if !s.isEmpty,!s.hasPrefix(prefix),!(s=="qiban-app-managed" && normalizedOriginAndPath(url)?.host=="qiban.app") {
                        if !(s.hasPrefix("Bearer "+prefix)) { return true }
                    }
                } else if let text=item as? String {
                    let trimmed=text.trimmingCharacters(in:.whitespacesAndNewlines)
                    if (trimmed.hasPrefix("{") || trimmed.hasPrefix("[")),let nested=try? JSONSerialization.jsonObject(with:Data(text.utf8)),scan(nested) { return true }
                } else if scan(item,inHeaders:lower=="headers") { return true }
            }
            return false
        }
        return scan(obj)
    }
    private static func firstNonEmptyURL(_ fields:[String:Any]) -> String? {
        for k in ["baseUrl","url","serverUrl"] {
            if let s = fields[k] as? String {
                let t = s.trimmingCharacters(in:.whitespacesAndNewlines)
                if !t.isEmpty { return t }
            }
        }
        if let h = fields["host"] as? String {
            let t = h.trimmingCharacters(in:.whitespacesAndNewlines)
            if isHttpURL(t) { return t }
        }
        return nil
    }
    private static func query(_ id:String)->[String:Any] {
        [kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:AppIdentity.keychainService,kSecAttrAccount as String:"chat-module-"+id]
    }
    private static func normalizedOriginAndPath(_ raw:String) -> (scheme:String,host:String,port:Int?,path:String)? {
        guard let c=URLComponents(string:raw),
              let scheme=c.scheme?.lowercased(),["http","https"].contains(scheme),
              let host=c.host?.lowercased(),!host.isEmpty,
              c.user==nil,c.password==nil,c.fragment==nil else { return nil }
        let defaultPort = (scheme == "https") ? 443 : 80
        let port = (c.port == defaultPort) ? nil : c.port
        let rawPath = c.path.isEmpty ? "/" : c.path
        let stdPath = URL(fileURLWithPath: rawPath).standardized.path
        let trimmed = stdPath.count > 1 ? stdPath.trimmingCharacters(in: CharacterSet(charactersIn:"/")) : ""
        return (scheme, host, port, trimmed)
    }
    private static func token(_ value:String,base:String,store:((String,Data) throws -> Void)?=nil) throws -> String {
        guard !value.isEmpty,!value.hasPrefix(prefix),!value.hasPrefix("Bearer "+prefix) else{return value}
        guard let norm=normalizedOriginAndPath(base) else {
            throw CompanionError.message("保存通讯凭据需要有效的服务地址。")
        }
        if norm.host=="qiban.app", value=="qiban-app-managed" {return value}
        let id=SHA256.hash(data:Data((base+"\n"+value).utf8)).map{String(format:"%02x",$0)}.joined()
        let data=try JSONEncoder().encode(Secret(base:base,value:value))
        if let store {
            try store(id,data)
            return prefix+id
        }
        let attributes:[String:Any]=[kSecValueData as String:data,kSecAttrAccessible as String:kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        let q=query(id),updated=SecItemUpdate(q as CFDictionary,attributes as CFDictionary)
        let status=updated==errSecItemNotFound ? SecItemAdd(q.merging(attributes){_,new in new} as CFDictionary,nil):updated
        guard status==errSecSuccess else{throw CompanionError.message("通讯密钥无法写入钥匙串。")}
        return prefix+id
    }
    static func protect(_ value:String,key:String,defaultBase:String="",store:((String,Data) throws -> Void)?=nil) throws -> String {
        guard !value.isEmpty, protectedKeys.contains(key) else{return value}
        let object=try JSONSerialization.jsonObject(with:Data(value.utf8))
        func walk(_ object:Any,base:String,headers:Bool=false) throws -> Any {
            if let list=object as? [Any] {return try list.map{try walk($0,base:base,headers:headers)}}
            guard var fields=object as? [String:Any] else{return object}
            let current=headers ? base : (firstNonEmptyURL(fields) ?? base)
            for (name,item) in fields {
                let lower=name.lowercased()
                if lower=="extrattsendpointstext",let text=item as? String {
                    fields[name]=try protectExtraTtsEndpointsText(text,store:store)
                } else if lower=="extrakeystext",let text=item as? String {
                    fields[name]=try protectExtraKeysText(text,defaultBase:defaultBase.isEmpty ? current : defaultBase,store:store)
                } else if lower=="serperapikey" || lower=="serper_api_key",let secret=item as? String {
                    fields[name]=try token(secret,base:serperCanonicalBase,store:store)
                } else if ((headers && !safeNonSecretHeaders.contains(lower)) || ["apikey","api_key","password","webdavpassword","authorization","api-key","x-api-key"].contains(lower)),let secret=item as? String {
                    fields[name]=try token(secret,base:current,store:store)
                } else if let text=item as? String {
                    let trimmed=text.trimmingCharacters(in:.whitespacesAndNewlines)
                    if (trimmed.hasPrefix("{") || trimmed.hasPrefix("[")),let embedded=try? JSONSerialization.jsonObject(with:Data(text.utf8)) {
                        fields[name]=String(decoding:try JSONSerialization.data(withJSONObject:walk(embedded,base:current),options:[.sortedKeys]),as:UTF8.self)
                    } else if name=="configJson",trimmed.hasPrefix("{") {
                        throw CompanionError.message("通讯工具配置格式无效。")
                    } else {
                        fields[name]=item
                    }
                } else {fields[name]=try walk(item,base:current,headers:lower=="headers")}
            }
            return fields
        }
        return String(decoding:try JSONSerialization.data(withJSONObject:walk(object,base:""),options:[.sortedKeys]),as:UTF8.self)
    }
    private static func resolve(_ token:String,url:URL) throws -> String {
        guard token.hasPrefix(prefix) else{return token}
        let id=String(token.dropFirst(prefix.count));guard id.count==64 else{throw CompanionError.message("通讯密钥引用无效。")}
        var q=query(id);q[kSecReturnData as String]=true;q[kSecMatchLimit as String]=kSecMatchLimitOne
        var item:CFTypeRef?;let result=SecItemCopyMatching(q as CFDictionary,&item)
        guard result==errSecSuccess,let data=item as? Data,let secret=try? JSONDecoder().decode(Secret.self,from:data) else{throw CompanionError.message("该通讯接口密钥不在本设备，请在提供商或工具设置中重新填写。")}
        guard let b=normalizedOriginAndPath(secret.base),
              let t=normalizedOriginAndPath(url.absoluteString),
              b.scheme == t.scheme, b.host == t.host, b.port == t.port,
              (b.path.isEmpty || t.path == b.path || t.path.hasPrefix(b.path + "/")) else {
            throw CompanionError.message("通讯密钥与目标地址不匹配，请重新填写此地址的密钥。")
        }
        return secret.value
    }
    static func headers(_ input:[String:String],url:URL) throws -> [String:String] {
        var result=input
        for (name,value) in input {
            if value.hasPrefix(prefix) {result[name]=try resolve(value,url:url)}
            else if value.hasPrefix("Bearer "+prefix) {result[name]="Bearer "+(try resolve(String(value.dropFirst(7)),url:url))}
            else if value.hasPrefix("Basic "),let bytes=Data(base64Encoded:String(value.dropFirst(6))),let pair=String(data:bytes,encoding:.utf8),let split=pair.firstIndex(of:":") {
                let user=String(pair[..<split]),password=String(pair[pair.index(after:split)...])
                if password.hasPrefix(prefix){result[name]="Basic "+Data((user+":"+(try resolve(password,url:url))).utf8).base64EncodedString()}
            }
        }
        return result
    }
    static func splitManagedHeaders(_ input: [String: String], url: URL, isManagedHost: Bool) throws -> (headers: [String: String], rawOverrideKey: String) {
        var filtered = input
        var rawOverrideKey = ""
        for (name, value) in input where name.lowercased() == "x-qiban-api-key" {
            if isManagedHost {
                rawOverrideKey = value.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            filtered.removeValue(forKey: name)
        }
        return (try headers(filtered, url: url), rawOverrideKey)
    }
    static func resolveManagedOverrideKey(
        _ rawKey: String,
        managedURL: URL,
        targetURL: URL,
        resolver: ((String, URL) throws -> String)? = nil
    ) throws -> String {
        let key = rawKey.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !key.isEmpty, key != "qiban-app-managed" else { return "" }
        guard key.hasPrefix(prefix) else { return key }
        let targetManaged = targetURL.scheme?.lowercased() == "https" && targetURL.host?.lowercased() == "qiban.app"
        let resolveFn = resolver ?? { token, url in try Self.resolve(token, url: url) }
        return try resolveFn(key, targetManaged ? managedURL : targetURL)
    }
}
