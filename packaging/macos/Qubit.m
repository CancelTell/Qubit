#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>

@interface Qubit : NSObject <NSApplicationDelegate, WKNavigationDelegate>
@property(strong) NSWindow *window;
@property(strong) WKWebView *web;
@end

@implementation Qubit
- (void)applicationDidFinishLaunching:(NSNotification *)note {
    NSMenu *bar = [NSMenu new];
    NSMenu *appMenu = [NSMenu new];
    [bar addItemWithTitle:@"Qubit" action:nil keyEquivalent:@""].submenu = appMenu;
    [appMenu addItemWithTitle:@"Завершить Qubit" action:@selector(terminate:) keyEquivalent:@"q"];
    NSMenu *edit = [[NSMenu alloc] initWithTitle:@"Правка"];
    [bar addItemWithTitle:@"Правка" action:nil keyEquivalent:@""].submenu = edit;
    [edit addItemWithTitle:@"Вырезать" action:@selector(cut:) keyEquivalent:@"x"];
    [edit addItemWithTitle:@"Копировать" action:@selector(copy:) keyEquivalent:@"c"];
    [edit addItemWithTitle:@"Вставить" action:@selector(paste:) keyEquivalent:@"v"];
    [edit addItemWithTitle:@"Выбрать всё" action:@selector(selectAll:) keyEquivalent:@"a"];
    NSApp.mainMenu = bar;
    NSRect area = NSScreen.mainScreen.visibleFrame;
    NSRect frame = NSMakeRect(0,0,MIN(1280,area.size.width*.95),MIN(840,area.size.height*.9));
    self.window = [[NSWindow alloc] initWithContentRect:frame
        styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskResizable|NSWindowStyleMaskMiniaturizable
        backing:NSBackingStoreBuffered defer:NO];
    self.window.title = @"Qubit";
    self.window.releasedWhenClosed = NO;
    self.window.minSize = NSMakeSize(360,480);
    self.web = [[WKWebView alloc] initWithFrame:frame configuration:[WKWebViewConfiguration new]];
    self.web.navigationDelegate = self;
    self.window.contentView = self.web;
    [self.window center];
    [self.window makeKeyAndOrderFront:nil];
    NSURL *url = [NSBundle.mainBundle URLForResource:@"index" withExtension:@"html" subdirectory:@"web"];
    [self.web loadFileURL:url allowingReadAccessToURL:url.URLByDeletingLastPathComponent];
}
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)app { return YES; }
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))handler {
    NSURL *url = action.request.URL;
    if (url.isFileURL && [url.path isEqualToString:[NSBundle.mainBundle pathForResource:@"index" ofType:@"html" inDirectory:@"web"]]) {
        handler(WKNavigationActionPolicyAllow);
        return;
    }
    if (action.navigationType == WKNavigationTypeLinkActivated && [url.scheme isEqual:@"https"])
        [NSWorkspace.sharedWorkspace openURL:url];
    handler(WKNavigationActionPolicyCancel);
}
- (void)webView:(WKWebView *)web didFinishNavigation:(WKNavigation *)navigation {
    if (![NSProcessInfo.processInfo.arguments containsObject:@"--smoke-test"]) return;
    [web evaluateJavaScript:@"document.querySelector('[data-a=guest]').click()" completionHandler:nil];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 6*NSEC_PER_SEC),dispatch_get_main_queue(),^{
        [web evaluateJavaScript:@"document.querySelector('#ask input').value='Стажировка SQL'; document.querySelector('#ask').requestSubmit(); !!document.querySelector('[data-a=\"position:sql\"]')"
            completionHandler:^(id ok, NSError *err) {
               NSLog(@"Qubit smoke test %@ %@", ok, err);
               exit([ok boolValue] ? 0 : 1);
            }];
    });
}
@end

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        NSApplication *app = NSApplication.sharedApplication;
        Qubit *delegate = [Qubit new];
        app.delegate = delegate;
        [app run];
        return delegate.window ? 0 : 1;
    }
}
