import base64
import json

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


def phone_backend(source):
    # Keep the existing authorization checks and use T3's own audio decoder.
    source = replace_once(
        source, "wJ=N(function*({models:e,...t}){let n=yield*E_;",
        "phoneCall=fn=>Qd({try:fn,catch:()=>Error(`Phone Dictation unavailable`)})"
        ".pipe(xl(()=>failEnvironmentInvalidRequest(`speech_unavailable`))),"
        "wJ=N(function*({models:e,...t}){let n=yield*E_;"
        "e=yield*phoneCall(()=>phone.list(n,e));",
    )
    source = replace_once(
        source, "transcribe:se,startStream:",
        "phoneWav:R(`SpeechService.phoneWav`)(function*(audio,encoding){"
        "const limit=16777216-44;"
        "if(!audio.byteLength||audio.byteLength>limit*(encoding===`float32`?2:1)"
        "||(encoding===`m4a`&&!qE(audio)))return yield*failEnvironmentInvalidRequest(`invalid_audio`);"
        "const decoded=encoding===`m4a`?yield*o(audio,limit):Hd(audio);"
        "if(L(decoded))return yield*failEnvironmentInvalidRequest(`invalid_audio`);"
        "return yield*$l({try:()=>XE(decodeSpeechPcm(decoded.value,encoding===`m4a`?`pcm16`:encoding)),"
        "catch:()=>new SpeechInvalidAudioError({byteLength:audio.byteLength,message:`Invalid audio`})}).pipe(mapSpeechError)"
        "}),transcribe:se,startStream:",
    )
    check = "const caller=yield*E_,grant=yield*phoneCall(()=>phone.selected(caller));"
    source = replace_once(
        source, "return yield*u(e.endpoint.identifier),yield*t.status.pipe(mapSpeechError)",
        "yield*u(e.endpoint.identifier);" + check +
        "return grant?phone.status:yield*t.status.pipe(mapSpeechError)",
    )
    for op, scope in [("prepareModel", ""), ("unloadModel()", ",rg")]:
        start = "yield*u(e.endpoint.identifier" + scope + ")"
        end = "yield*t." + op + ".pipe(mapSpeechError)"
        source = replace_once(source, start + "," + end, start + ";" + check + "if(!grant)" + end)
    source = replace_once(
        source, "return yield*u(e.endpoint.identifier,rg),yield*t.selectModel(e.payload.modelId).pipe(mapSpeechError,Y(wJ))",
        "yield*u(e.endpoint.identifier,rg);const caller=yield*E_;"
        "if(e.payload.modelId===phone.id){yield*phoneCall(()=>phone.select(caller));"
        "return yield*t.models(!1).pipe(mapSpeechError,Y(wJ))}"
        "const result=yield*t.selectModel(e.payload.modelId).pipe(mapSpeechError);"
        "yield*phoneCall(()=>phone.clear(caller));return yield*wJ(result)",
    )
    source = replace_once(
        source, "let{audio:r,encoding:i,options:a}=n.value;return{text:yield*t.transcribe",
        "let{audio:r,encoding:i,options:a}=n.value;" + check +
        "if(grant){const wav=yield*t.phoneWav(r,i);"
        "const text=yield*phoneCall(signal=>phone.transcribe(caller,grant,wav,signal));"
        "return{text:applySpeechAliases(text,a.speechCustomWords).trim()}}"
        "return{text:yield*t.transcribe",
    )
    return source


def backend(source):
    source = replace_once(
        source,
        "#!/usr/bin/env node\n",
        '#!/usr/bin/env node\nimport {phone,transcribeDesktop,accountStatus,configure} from "./accounts.mjs";\n\n',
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
    source = phone_backend(source)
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
    # Inline the helper to preserve the eight file slots in overlay v1.
    accounts = "tests/fixtures/accounts.mjs" if offline else "src/server/accounts.mjs"
    yield BASE + "accounts.mjs", replace_once(
        (root / accounts).read_bytes().decode(),
        'import { createPhone } from "./phone.mjs";',
        (root / "src/server/phone.mjs").read_bytes().decode(),
    ).encode()
    yield BASE + "transcribe.mjs", (root / "src/server/transcribe.mjs").read_bytes()
    # Bundle the offline guide inside the existing client slot.
    images = []
    for step in range(1, 8):
        image = root / f"docs/screenshots/phone-{step}.jpg"
        images.append("data:image/jpeg;base64," + base64.b64encode(image.read_bytes()).decode())
    guide = replace_once(
        (root / "src/client/phone-guide.js").read_bytes().decode(),
        "/* PHONE_IMAGES */ []", json.dumps(images),
    )
    yield ASSETS + "codex-lab.js", guide.encode() + b"\n" + (root / "src/client/account-picker.js").read_bytes()
    yield ASSETS + "codex-dictation.svg", (root / "assets/icon.svg").read_bytes()
