#if os(macOS)
import AppKit
import ApplicationServices

/// Reads only the focused writable editor. No key taps, clipboard, history,
/// screenshots, or persisted source text. Unsupported providers fail closed.
@MainActor enum FRIEditAccessibility {
    struct Snapshot {
        let element: AXUIElement
        let text: String
        let caret: Int
        let frame: CGRect
    }
    private static func value(_ element: AXUIElement, _ key: String) -> CFTypeRef? {
        var result: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element,key as CFString,&result) == .success else { return nil }
        return result
    }
    private static func parameter(_ element: AXUIElement, _ key: String, _ argument: CFTypeRef) -> CFTypeRef? {
        var result: CFTypeRef?
        guard AXUIElementCopyParameterizedAttributeValue(element,key as CFString,argument,&result) == .success else { return nil }
        return result
    }
    private static func range(_ raw: CFTypeRef?) -> CFRange? {
        guard let raw, CFGetTypeID(raw)==AXValueGetTypeID() else { return nil }
        var result=CFRange();guard AXValueGetValue(raw as! AXValue,.cfRange,&result) else { return nil };return result
    }
    private static func frame(_ element: AXUIElement) -> CGRect? {
        guard let position=value(element,kAXPositionAttribute), let size=value(element,kAXSizeAttribute),
              CFGetTypeID(position)==AXValueGetTypeID(),CFGetTypeID(size)==AXValueGetTypeID() else { return nil }
        var point=CGPoint.zero,extent=CGSize.zero
        guard AXValueGetValue(position as! AXValue,.cgPoint,&point),AXValueGetValue(size as! AXValue,.cgSize,&extent),extent.width>0,extent.height>0 else { return nil }
        return CGRect(origin:point,size:extent)
    }
    static func read(pid: pid_t) -> Snapshot? {
        guard AXIsProcessTrusted() else { return nil }
        let application=AXUIElementCreateApplication(pid);AXUIElementSetMessagingTimeout(application,0.15)
        if let window=value(application,kAXFocusedWindowAttribute),CFGetTypeID(window)==AXUIElementGetTypeID(),
           let title=value(window as! AXUIElement,kAXTitleAttribute) as? String,
           title.range(of:#"password|mật khẩu|sign.?in|đăng nhập|payment|thanh toán|incognito|inprivate|private browsing"#,options:[.regularExpression,.caseInsensitive]) != nil { return nil }
        guard let raw=value(application,kAXFocusedUIElementAttribute),CFGetTypeID(raw)==AXUIElementGetTypeID() else { return nil }
        let element=raw as! AXUIElement;AXUIElementSetMessagingTimeout(element,0.15)
        guard let role=value(element,kAXRoleAttribute) as? String,[kAXTextFieldRole,kAXTextAreaRole].contains(role),
              value(element,kAXSubroleAttribute) as? String != kAXSecureTextFieldSubrole,
              value(element,kAXEnabledAttribute) as? Bool != false,
              value(element,kAXFocusedAttribute) as? Bool == true else { return nil }
        let label=[kAXTitleAttribute,kAXDescriptionAttribute,kAXHelpAttribute].compactMap { value(element,$0) as? String }.joined(separator:" ")
        guard label.range(of:#"password|mật khẩu|otp|verification|one.time|credit.card"#,options:[.regularExpression,.caseInsensitive]) == nil else { return nil }
        var writable: DarwinBoolean=false
        guard AXUIElementIsAttributeSettable(element,kAXValueAttribute as CFString,&writable) == .success,writable.boolValue,
              let text=value(element,kAXValueAttribute) as? String,text.utf16.count<=12000,
              let selection=range(value(element,kAXSelectedTextRangeAttribute)),selection.length==0,selection.location>=0,selection.location<=text.utf16.count,
              let bounds=frame(element) else { return nil }
        return Snapshot(element:element,text:text,caret:selection.location,frame:bounds)
    }
    static func rectangles(_ sample: Snapshot, start: Int, end: Int) -> [NSRect] {
        guard start>=0,end>start,end<=sample.text.utf16.count,
              let first=parameter(sample.element,kAXLineForIndexParameterizedAttribute,NSNumber(value:start)) as? NSNumber,
              let last=parameter(sample.element,kAXLineForIndexParameterizedAttribute,NSNumber(value:end-1)) as? NSNumber,
              first.intValue>=0,last.intValue>=first.intValue,last.intValue-first.intValue<16 else { return [] }
        let top=NSScreen.screens.first?.frame.maxY ?? 0;var result:[NSRect]=[]
        for line in first.intValue...last.intValue {
            guard let whole=range(parameter(sample.element,kAXRangeForLineParameterizedAttribute,NSNumber(value:line))) else { return [] }
            let lo=max(start,whole.location),hi=min(end,whole.location+whole.length);guard hi>lo else { continue }
            var segment=CFRange(location:lo,length:hi-lo)
            guard let argument=AXValueCreate(.cfRange,&segment),
                  let raw=parameter(sample.element,kAXBoundsForRangeParameterizedAttribute,argument),CFGetTypeID(raw)==AXValueGetTypeID() else { return [] }
            var rect=CGRect.zero;guard AXValueGetValue(raw as! AXValue,.cgRect,&rect),rect.width>0,rect.height>0,sample.frame.insetBy(dx:-1,dy:-1).contains(rect) else { return [] }
            result.append(NSRect(x:rect.minX,y:top-rect.maxY,width:rect.width,height:rect.height))
        }
        return result
    }
}
#endif
