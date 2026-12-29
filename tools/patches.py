from asar import root

BASE = "apps/server/dist/"
ASSETS = BASE + "client/assets/"
SERVER = BASE + "server.mjs"


def replace_once(source, old, new):
    if source.count(old) != 1:
        raise ValueError(f"Unexpected anchor: {old[:55]}")
    return source.replace(old, new)


def contracts(source):
    for names in ("openai xai openrouter elevenlabs", "openai xai elevenlabs"):
        providers = ",".join(f"`{name}`" for name in names.split())
        source = replace_once(
            source, "[" + providers + "]", "[`codex-dictation`," + providers + "]"
        )
    status = "P(R)" if "elevenlabs:P(R)" in source else "g(E)"
    anchor = f"elevenlabs:{status}" + "}"
    text_type = "P(L)" if status == "P(R)" else "g(s)"
    source = replace_once(
        source,
        anchor,
        f'"codex-dictation":{status},dictationProfiles:{text_type},' + anchor,
    )
    return source.replace(
        "openai:`OpenAI`,xai:",
        '"codex-dictation":`Codex Dictation`,openai:`OpenAI`,xai:',
    )


def voice(source):
    source = replace_once(
        source,
        "function Gi(e){",
        'function Gi(e){if(e.provider==="codex-dictation")return dictationIcon($);',
    )
    source = replace_once(
        source,
        "(0,$.jsx)(Yr,{provider:x.provider",
        '(0,$.jsx)(x.provider==="codex-dictation"?CodexSetup:Yr,{provider:x.provider',
    )
    source = replace_once(
        source,
        "function Yr(e){",
        "const CodexSetup=setupDialog($,Q,$e,id=>xe(k(id)),g=>Ve(Ht(g)),(g,id)=>Ve(Jt(g,`codex-dictation`,id)));function Yr(e){",
    )
    source = replace_once(
        source,
        "C.filter(nc).map(tc)",
        "C.filter(nc).map(env=>tc(env,d.localDefaultEnvironmentId??(C.length===1?C[0].environmentId:null)))",
    )
    source = replace_once(
        source,
        "function tc(e){return{environment:e,choices:L.literals.map",
        'function tc(e,local){return{environment:e,choices:L.literals.filter(id=>id!=="codex-dictation"||local===e.environmentId).map',
    )
    source = replace_once(
        source,
        "control:(0,$.jsx)(Ci,{automaticLabel:",
        'control:d.cloudProvider==="codex-dictation"?(0,$.jsx)("span",{className:"text-sm",children:"Auto"}):(0,$.jsx)(Ci,{automaticLabel:',
    )
    source = replace_once(
        source,
        "ce=p;let h;if(e[74]",
        'ce=d.cloudProvider==="codex-dictation"?"Change ChatGPT account":p;let h;if(e[74]',
    )
    return 'import {dictationIcon,setupDialog} from "./codex-lab.js";\n' + source


def backend(source):
    source = replace_once(
        source,
        "#!/usr/bin/env node\n",
        '#!/usr/bin/env node\nimport {transcribeDesktop,accountStatus,configure} from "./accounts.mjs";\n\n',
    )
    source = replace_once(
        source,
        "yield*u(e.endpoint.identifier,rg);let{key:t}=e.payload",
        'yield*u(e.endpoint.identifier,rg);if(e.params.provider==="codex-dictation"){const principal=yield*E_;return yield*Qd({try:()=>configure(principal.subject,Zs(e.payload.key)?no(e.payload.key):null),catch:()=>Error("Profile unavailable")}).pipe(xl(()=>TA(`internal_error`,Error("Profile unavailable"))))}let{key:t}=e.payload',
    )
    source = replace_once(
        source,
        "CloudSpeech.setKey`)(function*(t,n){",
        'CloudSpeech.setKey`)(function*(t,n){if(t==="codex-dictation")return yield*new Zm({provider:t,reason:"unavailable"});',
    )
    source = replace_once(
        source,
        "let c=(yield*i)[e];if(!c)return yield*new Zm",
        'let c=(yield*i)[e];if(e!=="codex-dictation"&&!c)return yield*new Zm',
    )
    source = replace_once(
        source,
        "return yield*u(e.endpoint.identifier),yield*n.configured(e.query.warm).pipe(xl(e=>TA(`internal_error`,e)))",
        "yield*u(e.endpoint.identifier);const keys=yield*n.configured(e.query.warm).pipe(xl(e=>TA(`internal_error`,e)));"
        'const principal=yield*E_;if(e.query.warm&&e.query.warm!=="codex-dictation")return keys;const status=yield*Qd({try:()=>accountStatus(principal.subject),catch:()=>Error("Profile unavailable")}).pipe(xl(e=>TA(`internal_error`,e)));return {...keys,...status}',
    )
    return replace_once(
        source,
        "let d=yield*a(c,(t,n)=>new Zm",
        'if(e==="codex-dictation"){'
        "const principal=yield*E_;"
        "const text=yield*Qd({try:signal=>transcribeDesktop(principal.subject,l,signal),"
        'catch:error=>new Zm({provider:e,reason:error?.status===429?"rate-limit":"unavailable"})});'
        "return applySpeechAliases(text,n.speechCustomWords).trim()}"
        "let d=yield*a(c,(t,n)=>new Zm",
    )


def locate(archive, directory, prefix, suffix, marker):
    matches = [
        directory + name
        for name in archive.names(directory)
        if name.startswith(prefix)
        and name.endswith(suffix)
        and marker in archive.read(directory + name)
    ]
    if len(matches) != 1:
        raise ValueError(f"Expected one {prefix} bundle, found {len(matches)}")
    return matches[0]


def changes(archive, *, offline=False):
    read = archive.read
    provider_list = b"[`openai`,`xai`,`openrouter`,`elevenlabs`]"
    voice_path = locate(
        archive, ASSETS, "_chat.settings.voice-", ".js", b"automaticLabel:"
    )
    client = locate(archive, ASSETS, "ownerWindow-", ".js", provider_list)
    settings = locate(archive, BASE, "settings-", ".mjs", provider_list)
    for path, transform in [
        (voice_path, voice),
        (client, contracts),
        (settings, contracts),
        (SERVER, backend),
    ]:
        yield path, transform(read(path).decode()).encode()
    yield (
        BASE + "accounts.mjs",
        (
            root
            / ("tests/fixtures/accounts.mjs" if offline else "src/server/accounts.mjs")
        ).read_bytes(),
    )
    yield BASE + "transcribe.mjs", (root / "src/server/transcribe.mjs").read_bytes()
    yield ASSETS + "codex-lab.js", (root / "src/client/account-picker.js").read_bytes()
    yield ASSETS + "codex-dictation.svg", (root / "assets/icon.svg").read_bytes()
