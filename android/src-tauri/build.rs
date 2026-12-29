fn main() {
    // Newer phones use 16 KB memory pages; the NDK we build with (27) still links for 4 KB.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android") {
        println!("cargo:rustc-link-arg=-Wl,-z,max-page-size=16384");
    }
    // The plugins live in this app (Kotlin: VoicePlugin.kt, BrainPlugin.kt, PilotPlugin.kt, CommandPlugin.kt, UpdatePlugin.kt): declare
    // their commands so the HUD may call them (capabilities/default.json).
    let plugin = |commands: &'static [&'static str]| {
        tauri_build::InlinedPlugin::new()
            .commands(commands)
            .default_permission(tauri_build::DefaultPermissionRule::AllowAllCommands)
    };
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .plugin(
                "ultronvoice",
                plugin(&[
                    "listen",
                    "speak",
                    "stop",
                    "qr",
                    "registerListener",
                    "register_listener",
                    "removeListener",
                    "remove_listener",
                ]),
            )
            .plugin(
                "ultronbrain",
                plugin(&[
                    "cloud",
                    "aistop",
                    "gemma",
                    "gemmawarm",
                    "gemmaget",
                    "gemmastatus",
                    "gemmadelete",
                    "open",
                    "paste",
                    "saveqr",
                    "vaultget",
                    "vaultset",
                ]),
            )
            .plugin("ultronpilot", plugin(&["state", "allow", "fly", "halt", "learn", "replay", "lessons", "unlearn"]))
            .plugin("ultroncommand", plugin(&["run", "lookup"]))
            .plugin("ultronupdate", plugin(&["state", "get", "install"]))
            .plugin(
                "ultronpro",
                plugin(&[
                    "overlay",
                    "overlaystate",
                    "auth",
                    "biometricavailable",
                    "consumepending",
                    "openassistantsettings",
                    "mediastate",
                    "mediacontrol",
                    "opennotifsettings",
                    "requestmediapermission",
                    "scanlocalmedia",
                    "searchvideos",
                    "setbrightness",
                    "keepscreenon",
                    "setorientation",
                    "enterpip",
                    "openexternalurl",
                    "vpnstatus",
                    "openvpnsettings",
                    "launchvpnapp",
                    "launchbikehud",
                    "bikehudstate",
                    "setbikelockhud",
                    "accessstatus",
                    "requestallruntime",
                    "openaccess",
                    "registerListener",
                    "register_listener",
                    "removeListener",
                    "remove_listener",
                ]),
            ),
    )
    .expect("tauri build");
}
