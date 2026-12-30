#!/usr/bin/env python3
"""Write GraphPlus.xcodeproj from the files under GraphPlus/.

Swift files go to Compile Sources; the engine scripts (*.js) and the asset catalog go to
Copy Bundle Resources (listed explicitly, so Xcode never tries to "compile" the .js files).
Run again after adding or removing files:  python3 graphplus-ios/scripts/gen_xcodeproj.py
"""
import hashlib, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
APP = ROOT / "GraphPlus"
PROJ = ROOT / "GraphPlus.xcodeproj"
BUNDLE_ID = "io.github.lethaeian.graphplus"


def uid(*parts):
    return hashlib.md5("/".join(parts).encode()).hexdigest()[:24].upper()


swift = sorted(p for p in APP.rglob("*.swift"))
js = sorted(p for p in APP.rglob("*.js"))
assets = sorted(p for p in APP.glob("*.xcassets"))

refs, groups = {}, {}            # path -> (id, type), dir -> [child ids]


def add(p, ftype):
    rel = p.relative_to(APP)
    refs[str(rel)] = (uid("ref", str(rel)), ftype)
    groups.setdefault(str(rel.parent), []).append(refs[str(rel)][0])


for p in swift: add(p, "sourcecode.swift")
for p in js: add(p, "sourcecode.javascript")
for p in assets: add(p, "folder.assetcatalog")

APP_GROUP, MAIN_GROUP, PRODUCTS = uid("group", "app"), uid("group", "main"), uid("group", "products")
PRODUCT = uid("product")
TARGET, PROJECT = uid("target"), uid("project")
SRC_PHASE, RES_PHASE, FW_PHASE = uid("phase", "src"), uid("phase", "res"), uid("phase", "fw")
CL_PROJ, CL_TGT = uid("cl", "proj"), uid("cl", "tgt")
CFG = {k: uid("cfg", k) for k in ("pd", "pr", "td", "tr")}

o = []
w = o.append
w("// !$*UTF8*$!\n{\n\tarchiveVersion = 1;\n\tclasses = {\n\t};\n\tobjectVersion = 56;\n\tobjects = {\n")

w("\n/* Begin PBXBuildFile section */\n")
build = {}
for rel, (rid, t) in refs.items():
    bid = uid("build", rel); build[rel] = bid
    name = pathlib.Path(rel).name
    phase = "Sources" if t == "sourcecode.swift" else "Resources"
    w(f"\t\t{bid} /* {name} in {phase} */ = {{isa = PBXBuildFile; fileRef = {rid} /* {name} */; }};\n")
w("/* End PBXBuildFile section */\n")

w("\n/* Begin PBXFileReference section */\n")
for rel, (rid, t) in refs.items():
    name = pathlib.Path(rel).name
    w(f"\t\t{rid} /* {name} */ = {{isa = PBXFileReference; lastKnownFileType = {t}; path = \"{name}\"; sourceTree = \"<group>\"; }};\n")
w(f"\t\t{PRODUCT} /* GraphPlus.app */ = {{isa = PBXFileReference; explicitFileType = wrapper.application; includeInIndex = 0; path = GraphPlus.app; sourceTree = BUILT_PRODUCTS_DIR; }};\n")
w("/* End PBXFileReference section */\n")

w(f"""
/* Begin PBXFrameworksBuildPhase section */
\t\t{FW_PHASE} /* Frameworks */ = {{
\t\t\tisa = PBXFrameworksBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = (
\t\t\t);
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};
/* End PBXFrameworksBuildPhase section */
""")

w("\n/* Begin PBXGroup section */\n")
sub_ids = {}
for d in sorted(groups):
    if d != ".":
        sub_ids[d] = uid("group", d)
app_children = [refs[r][0] for r in refs if str(pathlib.Path(r).parent) == "."] + list(sub_ids.values())
w(f"\t\t{MAIN_GROUP} = {{\n\t\t\tisa = PBXGroup;\n\t\t\tchildren = (\n\t\t\t\t{APP_GROUP} /* GraphPlus */,\n\t\t\t\t{PRODUCTS} /* Products */,\n\t\t\t);\n\t\t\tsourceTree = \"<group>\";\n\t\t}};\n")
w(f"\t\t{PRODUCTS} /* Products */ = {{\n\t\t\tisa = PBXGroup;\n\t\t\tchildren = (\n\t\t\t\t{PRODUCT} /* GraphPlus.app */,\n\t\t\t);\n\t\t\tname = Products;\n\t\t\tsourceTree = \"<group>\";\n\t\t}};\n")
w(f"\t\t{APP_GROUP} /* GraphPlus */ = {{\n\t\t\tisa = PBXGroup;\n\t\t\tchildren = (\n" + "".join(f"\t\t\t\t{c},\n" for c in app_children) + "\t\t\t);\n\t\t\tpath = GraphPlus;\n\t\t\tsourceTree = \"<group>\";\n\t\t};\n")
for d, gid in sub_ids.items():
    w(f"\t\t{gid} /* {d} */ = {{\n\t\t\tisa = PBXGroup;\n\t\t\tchildren = (\n" + "".join(f"\t\t\t\t{c},\n" for c in groups[d]) + f"\t\t\t);\n\t\t\tpath = \"{d}\";\n\t\t\tsourceTree = \"<group>\";\n\t\t}};\n")
w("/* End PBXGroup section */\n")

w(f"""
/* Begin PBXNativeTarget section */
\t\t{TARGET} /* GraphPlus */ = {{
\t\t\tisa = PBXNativeTarget;
\t\t\tbuildConfigurationList = {CL_TGT} /* Build configuration list for PBXNativeTarget "GraphPlus" */;
\t\t\tbuildPhases = (
\t\t\t\t{SRC_PHASE} /* Sources */,
\t\t\t\t{FW_PHASE} /* Frameworks */,
\t\t\t\t{RES_PHASE} /* Resources */,
\t\t\t);
\t\t\tbuildRules = (
\t\t\t);
\t\t\tdependencies = (
\t\t\t);
\t\t\tname = GraphPlus;
\t\t\tproductName = GraphPlus;
\t\t\tproductReference = {PRODUCT} /* GraphPlus.app */;
\t\t\tproductType = "com.apple.product-type.application";
\t\t}};
/* End PBXNativeTarget section */

/* Begin PBXProject section */
\t\t{PROJECT} /* Project object */ = {{
\t\t\tisa = PBXProject;
\t\t\tattributes = {{
\t\t\t\tBuildIndependentTargetsInParallel = 1;
\t\t\t\tLastSwiftUpdateCheck = 1600;
\t\t\t\tLastUpgradeCheck = 1600;
\t\t\t\tTargetAttributes = {{
\t\t\t\t\t{TARGET} = {{
\t\t\t\t\t\tCreatedOnToolsVersion = 16.0;
\t\t\t\t\t}};
\t\t\t\t}};
\t\t\t}};
\t\t\tbuildConfigurationList = {CL_PROJ} /* Build configuration list for PBXProject "GraphPlus" */;
\t\t\tcompatibilityVersion = "Xcode 14.0";
\t\t\tdevelopmentRegion = ja;
\t\t\thasScannedForEncodings = 0;
\t\t\tknownRegions = (
\t\t\t\tja,
\t\t\t\tBase,
\t\t\t);
\t\t\tmainGroup = {MAIN_GROUP};
\t\t\tproductRefGroup = {PRODUCTS} /* Products */;
\t\t\tprojectDirPath = "";
\t\t\tprojectRoot = "";
\t\t\ttargets = (
\t\t\t\t{TARGET} /* GraphPlus */,
\t\t\t);
\t\t}};
/* End PBXProject section */
""")

def phase(pid, isa, name, rels):
    w(f"\t\t{pid} /* {name} */ = {{\n\t\t\tisa = {isa};\n\t\t\tbuildActionMask = 2147483647;\n\t\t\tfiles = (\n")
    for r in rels:
        w(f"\t\t\t\t{build[r]} /* {pathlib.Path(r).name} in {name} */,\n")
    w("\t\t\t);\n\t\t\trunOnlyForDeploymentPostprocessing = 0;\n\t\t};\n")

w("\n/* Begin PBXResourcesBuildPhase section */\n")
phase(RES_PHASE, "PBXResourcesBuildPhase", "Resources", [r for r, (_, t) in refs.items() if t != "sourcecode.swift"])
w("/* End PBXResourcesBuildPhase section */\n")
w("\n/* Begin PBXSourcesBuildPhase section */\n")
phase(SRC_PHASE, "PBXSourcesBuildPhase", "Sources", [r for r, (_, t) in refs.items() if t == "sourcecode.swift"])
w("/* End PBXSourcesBuildPhase section */\n")

common = """\t\t\t\tALWAYS_SEARCH_USER_PATHS = NO;
\t\t\t\tASSETCATALOG_COMPILER_GENERATE_SWIFT_ASSET_SYMBOL_EXTENSIONS = YES;
\t\t\t\tCLANG_ENABLE_MODULES = YES;
\t\t\t\tCLANG_ENABLE_OBJC_ARC = YES;
\t\t\t\tCOPY_PHASE_STRIP = NO;
\t\t\t\tENABLE_STRICT_OBJC_MSGSEND = YES;
\t\t\t\tENABLE_USER_SCRIPT_SANDBOXING = YES;
\t\t\t\tGCC_C_LANGUAGE_STANDARD = gnu17;
\t\t\t\tIPHONEOS_DEPLOYMENT_TARGET = 17.0;
\t\t\t\tLOCALIZATION_PREFERS_STRING_CATALOGS = YES;
\t\t\t\tSDKROOT = iphoneos;
"""
proj_debug = common + """\t\t\t\tDEBUG_INFORMATION_FORMAT = dwarf;
\t\t\t\tENABLE_TESTABILITY = YES;
\t\t\t\tGCC_OPTIMIZATION_LEVEL = 0;
\t\t\t\tONLY_ACTIVE_ARCH = YES;
\t\t\t\tSWIFT_ACTIVE_COMPILATION_CONDITIONS = "DEBUG $(inherited)";
\t\t\t\tSWIFT_OPTIMIZATION_LEVEL = "-Onone";
"""
proj_release = common + """\t\t\t\tDEBUG_INFORMATION_FORMAT = "dwarf-with-dsym";
\t\t\t\tENABLE_NS_ASSERTIONS = NO;
\t\t\t\tSWIFT_COMPILATION_MODE = wholemodule;
\t\t\t\tVALIDATE_PRODUCT = YES;
"""
target = f"""\t\t\t\tASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;
\t\t\t\tCODE_SIGN_STYLE = Automatic;
\t\t\t\tCURRENT_PROJECT_VERSION = 1;
\t\t\t\tDEVELOPMENT_TEAM = "";
\t\t\t\tENABLE_PREVIEWS = YES;
\t\t\t\tGENERATE_INFOPLIST_FILE = YES;
\t\t\t\tINFOPLIST_KEY_CFBundleDisplayName = "Graph+";
\t\t\t\tINFOPLIST_KEY_LSApplicationCategoryType = "public.app-category.education";
\t\t\t\tINFOPLIST_KEY_UIApplicationSceneManifest_Generation = YES;
\t\t\t\tINFOPLIST_KEY_UIApplicationSupportsIndirectInputEvents = YES;
\t\t\t\tINFOPLIST_KEY_UILaunchScreen_Generation = YES;
\t\t\t\tINFOPLIST_KEY_UISupportedInterfaceOrientations_iPad = "UIInterfaceOrientationPortrait UIInterfaceOrientationPortraitUpsideDown UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight";
\t\t\t\tINFOPLIST_KEY_UISupportedInterfaceOrientations_iPhone = UIInterfaceOrientationPortrait;
\t\t\t\tLD_RUNPATH_SEARCH_PATHS = (
\t\t\t\t\t"$(inherited)",
\t\t\t\t\t"@executable_path/Frameworks",
\t\t\t\t);
\t\t\t\tMARKETING_VERSION = 1.0;
\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = "{BUNDLE_ID}";
\t\t\t\tPRODUCT_NAME = "$(TARGET_NAME)";
\t\t\t\tSWIFT_EMIT_LOC_STRINGS = YES;
\t\t\t\tSWIFT_VERSION = 5.0;
\t\t\t\tTARGETED_DEVICE_FAMILY = "1,2";
"""

def cfg(cid, name, body):
    w(f"\t\t{cid} /* {name} */ = {{\n\t\t\tisa = XCBuildConfiguration;\n\t\t\tbuildSettings = {{\n{body}\t\t\t}};\n\t\t\tname = {name};\n\t\t}};\n")

w("\n/* Begin XCBuildConfiguration section */\n")
cfg(CFG["pd"], "Debug", proj_debug)
cfg(CFG["pr"], "Release", proj_release)
cfg(CFG["td"], "Debug", target)
cfg(CFG["tr"], "Release", target)
w("/* End XCBuildConfiguration section */\n")

w(f"""
/* Begin XCConfigurationList section */
\t\t{CL_PROJ} /* Build configuration list for PBXProject "GraphPlus" */ = {{
\t\t\tisa = XCConfigurationList;
\t\t\tbuildConfigurations = (
\t\t\t\t{CFG['pd']} /* Debug */,
\t\t\t\t{CFG['pr']} /* Release */,
\t\t\t);
\t\t\tdefaultConfigurationIsVisible = 0;
\t\t\tdefaultConfigurationName = Release;
\t\t}};
\t\t{CL_TGT} /* Build configuration list for PBXNativeTarget "GraphPlus" */ = {{
\t\t\tisa = XCConfigurationList;
\t\t\tbuildConfigurations = (
\t\t\t\t{CFG['td']} /* Debug */,
\t\t\t\t{CFG['tr']} /* Release */,
\t\t\t);
\t\t\tdefaultConfigurationIsVisible = 0;
\t\t\tdefaultConfigurationName = Release;
\t\t}};
/* End XCConfigurationList section */
\t}};
\trootObject = {PROJECT} /* Project object */;
}}
""")

PROJ.mkdir(exist_ok=True)
(PROJ / "project.pbxproj").write_text("".join(o), encoding="utf-8")

scheme_dir = PROJ / "xcshareddata" / "xcschemes"
scheme_dir.mkdir(parents=True, exist_ok=True)
ref = f"""<BuildableReference BuildableIdentifier = "primary" BlueprintIdentifier = "{TARGET}" BuildableName = "GraphPlus.app" BlueprintName = "GraphPlus" ReferencedContainer = "container:GraphPlus.xcodeproj">
         </BuildableReference>"""
(scheme_dir / "GraphPlus.xcscheme").write_text(f"""<?xml version="1.0" encoding="UTF-8"?>
<Scheme LastUpgradeVersion = "1600" version = "1.7">
   <BuildAction parallelizeBuildables = "YES" buildImplicitDependencies = "YES">
      <BuildActionEntries>
         <BuildActionEntry buildForTesting = "YES" buildForRunning = "YES" buildForProfiling = "YES" buildForArchiving = "YES" buildForAnalyzing = "YES">
            {ref}
         </BuildActionEntry>
      </BuildActionEntries>
   </BuildAction>
   <TestAction buildConfiguration = "Debug" selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB" shouldUseLaunchSchemeArgsEnv = "YES">
   </TestAction>
   <LaunchAction buildConfiguration = "Debug" selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB" launchStyle = "0" useCustomWorkingDirectory = "NO" ignoresPersistentStateOnLaunch = "NO" debugDocumentVersioning = "YES" debugServiceExtension = "internal" allowLocationSimulation = "YES">
      <BuildableProductRunnable runnableDebuggingMode = "0">
         {ref}
      </BuildableProductRunnable>
   </LaunchAction>
   <ProfileAction buildConfiguration = "Release" shouldUseLaunchSchemeArgsEnv = "YES" savedToolIdentifier = "" useCustomWorkingDirectory = "NO" debugDocumentVersioning = "YES">
      <BuildableProductRunnable runnableDebuggingMode = "0">
         {ref}
      </BuildableProductRunnable>
   </ProfileAction>
   <AnalyzeAction buildConfiguration = "Debug">
   </AnalyzeAction>
   <ArchiveAction buildConfiguration = "Release" revealArchiveInOrganizer = "YES">
   </ArchiveAction>
</Scheme>
""", encoding="utf-8")
print(f"wrote {PROJ.name}: {len(swift)} swift, {len(js)} js, {len(assets)} asset catalog(s)")
