// Overlay v1 owns codex-lab.js and its sibling icon. Keep the icon URL relative.
export function dictationIcon({ jsx }, size = 16) {
  return jsx("img", {
    src: new URL("./codex-dictation.svg", import.meta.url).href,
    width: size,
    height: size,
    alt: "",
    "aria-hidden": true,
  });
}
const messages = {
  loading: ["Looking for accounts", "Шукаємо акаунти"],
  desktop: [
    "Open Voice in the T3 Code desktop app to choose an account",
    "Вибери акаунт у Voice в десктопній версії T3 Code",
  ],
  empty: [
    "Sign in to ChatGPT to start dictating",
    "Увійди в ChatGPT, щоб диктувати",
  ],
  load: [
    "Reopen Voice to try loading your accounts again",
    "Відкрий Voice ще раз, щоб завантажити акаунти",
  ],
  cancelError: [
    "Couldn’t cancel sign-in, try again",
    "Не вдалося скасувати вхід, спробуй ще раз",
  ],
  saving: ["Saving", "Зберігаємо"],
  loginError: [
    "Couldn’t sign in with Codex CLI 0.180.0",
    "Не вдалося увійти через Codex CLI 0.180.0",
  ],
  failed: [
    "Check your Codex login and try again",
    "Перевір вхід у Codex і спробуй ще раз",
  ],
};
const localeKey = "codex-dictation.language";
export function setupDialog(runtime, React, select, prepare, load, save) {
  const { jsx, jsxs } = runtime;
  return function AccountPicker({ environment, close }) {
    const ref = React.useRef(null);
    const connection = prepare(environment.environmentId);
    const [uk, setUk] = React.useState(
      () => localStorage.getItem(localeKey) === "uk",
    );
    const tr = (en, ua) => (uk ? ua : en);
    const [accounts, setAccounts] = React.useState([]);
    const [choice, choose] = React.useState("");
    const [message, setMessage] = React.useState("loading");
    const [busy, setBusy] = React.useState(false);
    const [login, setLogin] = React.useState(null);
    const overlay = React.useRef(null);
    const [local, setLocal] = React.useState(false);
    async function refresh() {
      const result = await load(connection);
      if (!result.dictationProfiles) {
        setMessage("desktop");
        return;
      }
      const data = JSON.parse(result.dictationProfiles);
      setLocal(true);
      setAccounts(data.accounts);
      choose(data.active || data.accounts[0]?.id || "");
      setMessage(data.accounts.length ? "" : "empty");
    }
    React.useEffect(() => {
      const dialog = ref.current;
      dialog.showModal();
      refresh().catch(() => setMessage("load"));
      return () => dialog.close();
    }, []);
    React.useEffect(() => {
      if (!login) return;
      const dialog = overlay.current;
      dialog.showModal();
      return () => dialog.close();
    }, [login]);

    async function cancelLogin() {
      if (login.cancelled) return;
      login.cancelled = true;
      try {
        await save(connection, "cancel:" + login.id);
      } catch {
        if (!login.finished) {
          login.cancelled = false;
          setMessage("cancelError");
        }
      }
    }

    async function apply(id) {
      const attempt = id === "login" ? { id: crypto.randomUUID() } : null;
      setLogin(attempt);
      setBusy(true);
      setMessage(attempt ? "" : "saving");
      try {
        await save(connection, attempt ? "login:" + attempt.id : id);
        if (attempt) {
          if (!attempt.cancelled) await refresh();
          else setMessage("");
          return;
        }
        select({
          kind: "cloud",
          provider: "codex-dictation",
          environmentId: environment.environmentId,
        });
        close();
      } catch {
        setMessage(id === "login" ? "loginError" : "failed");
      } finally {
        if (attempt) attempt.finished = true;
        setLogin(null);
        setBusy(false);
      }
    }
    return jsxs("dialog", {
      ref,
      onClick: (event) => {
        if (busy || event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const { clientX: x, clientY: y } = event;
        if (
          x < rect.left ||
          x >= rect.right ||
          y < rect.top ||
          y >= rect.bottom
        )
          close();
      },
      onCancel: (e) => {
        if (busy) e.preventDefault();
        else close();
      },
      onKeyDown: (e) => {
        if (e.key === "Escape") e.stopPropagation();
      },
      "aria-labelledby": "dictation-title",
      className: "rounded-xl border shadow-xl bg-background text-foreground",
      style: {
        margin: "auto",
        width: 432,
        border: "1px solid #8978e6",
        boxShadow: "0 12px 52px #0006,0 0 0 3px #8978e61a",
        maxWidth: "94vw",
        padding: 24,
        fontSize: 14,
      },
      children: [
        jsxs("header", {
          className: "flex items-center",
          style: { gap: 11, marginBottom: 22 },
          children: [
            dictationIcon(runtime, 36),
            jsx("h2", {
              id: "dictation-title",
              className: "font-semibold",
              style: { fontSize: 18 },
              children: "Codex Dictation",
            }),
            jsx("button", {
              className: "rounded-md border",
              "aria-label": tr("Switch to Ukrainian", "Перейти на англійську"),
              style: { marginLeft: "auto", padding: "4px 9px", fontSize: 12 },
              onClick: () => {
                localStorage.setItem(localeKey, uk ? "en" : "uk");
                setUk(!uk);
              },
              children: tr("Українська", "English"),
            }),
          ],
        }),
        accounts.length > 0 &&
          jsxs("label", {
            style: { display: "block", fontSize: 13, fontWeight: 500 },
            children: [
              tr(
                "ChatGPT account for dictation",
                "Акаунт ChatGPT для диктування",
              ),
              jsx("select", {
                value: choice,
                disabled: busy,
                onChange: (e) => choose(e.target.value),
                className: "bg-background text-foreground border rounded-md",
                style: {
                  display: "block",
                  width: "100%",
                  padding: "9px 10px",
                  marginTop: 7,
                  fontSize: 14,
                  cursor: "pointer",
                  appearance: "auto",
                },
                children: accounts.map(({ id, name }) =>
                  jsx(
                    "option",
                    {
                      value: id,
                      className: "bg-background text-foreground",
                      children: name,
                    },
                    id,
                  ),
                ),
              }),
            ],
          }),
        local &&
          jsx("button", {
            disabled: busy,
            onClick: () => apply("login"),
            className: "text-foreground",
            style: { fontSize: 13, marginTop: 10, fontWeight: 500 },
            children: tr(
              "+ Sign in with another account",
              "+ Увійти в інший акаунт",
            ),
          }),
        login &&
          jsxs("dialog", {
            ref: overlay,
            "aria-labelledby": "login-heading",
            className: "bg-background text-foreground rounded-xl",
            style: {
              margin: "auto",
              width: 330,
              maxWidth: "88vw",
              padding: 24,
              textAlign: "center",
              border: "1px solid #8978e6",
              boxShadow: "0 0 0 100vmax #000a",
            },
            onCancel: (e) => {
              e.preventDefault();
              e.stopPropagation();
              cancelLogin();
            },
            children: [
              jsx("div", {
                style: { display: "flex", justifyContent: "center" },
                children: dictationIcon(runtime, 38),
              }),
              jsx("h3", {
                id: "login-heading",
                style: { fontWeight: 600, fontSize: 18, margin: "14px 0 6px" },
                children: tr("Continue in your browser", "Увійди у браузері"),
              }),
              jsx("p", {
                role: "status",
                className: "text-muted-foreground",
                style: { fontSize: 13, lineHeight: 1.5, marginBottom: 18 },
                children:
                  message === "cancelError"
                    ? tr(...messages.cancelError)
                    : tr(
                        "After you sign in to ChatGPT, return here to choose your account",
                        "Після входу в ChatGPT повернися сюди й вибери акаунт",
                      ),
              }),
              jsx("button", {
                className: "rounded-md border",
                style: { padding: "7px 20px" },
                onClick: cancelLogin,
                children: tr("Cancel", "Скасувати"),
              }),
            ],
          }),
        !login &&
          message &&
          jsx("p", {
            role: "status",
            style: { marginTop: 10 },
            children: tr(...messages[message]),
          }),
        jsx("p", {
          className: "text-muted-foreground",
          style: { margin: "18px 0", fontSize: 13, lineHeight: 1.5 },
          children: tr(
            "When you stop recording, T3 Code sends the audio to ChatGPT for transcription",
            "Коли ти зупиняєш запис, T3 Code надсилає аудіо в ChatGPT для розпізнавання",
          ),
        }),
        jsxs("footer", {
          className: "flex justify-end gap-2",
          children: [
            jsx("button", {
              className: "rounded-md border",
              style: { padding: "7px 14px" },
              disabled: busy,
              onClick: close,
              children: tr("Cancel", "Скасувати"),
            }),
            jsx("button", {
              className: "rounded-md",
              disabled: busy || !choice,
              onClick: () => apply(choice),
              style: {
                padding: "7px 16px",
                background: "#5944db",
                color: "white",
                opacity: busy || !choice?.length ? 0.5 : 1,
                fontWeight: 600,
              },
              children: tr("Use account", "Вибрати акаунт"),
            }),
          ],
        }),
        jsx("p", {
          className: "text-muted-foreground border-t",
          style: { fontSize: 12, marginTop: 18, paddingTop: 14 },
          children: tr(
            "Not affiliated with OpenAI or T3 Code",
            "Ми не пов’язані з OpenAI чи T3 Code",
          ),
        }),
      ],
    });
  };
}
