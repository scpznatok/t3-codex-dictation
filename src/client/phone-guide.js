// The installer inlines the same screenshots used in the README.
const phoneImages = /* PHONE_IMAGES */ [];

function makePhoneGuide(runtime, React) {
  const { jsx, jsxs } = runtime;
  return function PhoneGuide({ tr, dismiss }) {
    const [step, setStep] = React.useState(0);
    const dialog = React.useRef(null);
    const titleId = React.useId();
    React.useEffect(() => {
      const node = dialog.current;
      node.showModal();
      return () => node.close();
    }, []);

    const strong = (children) => jsx("strong", { children });
    const ready = jsx("strong", {
      style: { color: "light-dark(#6438ce, #b59aff)" },
      children: "Ready",
    });
    const model = strong("Codex Dictation (ChatGPT Cloud)");
    const steps = [
      [
        tr("Open Settings", "Відкрийте налаштування"),
        tr("In T3 Code on your iPhone or Android device, tap the gear icon in the bottom-right corner",
           "У T3 Code на iPhone або Android натисніть на шестерню внизу праворуч"),
      ],
      [
        tr("Open Voice", "Відкрийте Voice"),
        jsxs("span", { children: [
          tr("Find ", "Знайдіть рядок "), strong("Voice"),
          tr(" with the microphone icon and tap it", " з іконкою мікрофона й натисніть на нього"),
        ] }),
      ],
      [
        tr("Select your computer", "Виберіть комп’ютер"),
        jsxs("span", { children: [tr("Turn on ", "Увімкніть перемикач "), strong("Enable dictation")] }),
        jsxs("span", { children: [
          tr("Under ", "Нижче в розділі "), strong("Transcribe on"),
          tr(", select your computer. In this example, it’s called ", " виберіть свій комп’ютер. На скриншоті він називається "),
          strong("My PC"),
        ] }),
      ],
      [
        tr("Confirm the connection", "Підтвердьте підключення"),
        jsxs("span", { children: [
          tr("Check your computer’s name and tap ", "Перевірте назву комп’ютера й натисніть "),
          strong("Use environment"),
        ] }),
      ],
      [
        tr("Open the model list", "Відкрийте список моделей"),
        jsxs("span", { children: [
          tr("Tap the currently selected model below your computer’s name. In this example, it’s ",
             "Під назвою ПК натисніть на рядок із вибраною моделлю. На скриншоті це "),
          strong("Parakeet Ultra"),
        ] }),
        jsxs("span", { children: [
          tr("Leave ", "Залиште "), strong("Raw audio"), tr(" turned off", " вимкненим"),
        ] }),
      ],
      [
        tr("Select Codex Dictation", "Виберіть Codex Dictation"),
        jsxs("span", { children: [
          tr("1. Type ", "1. У полі пошуку введіть "), strong("Codex"), tr(" in the search bar", ""),
        ] }),
        jsxs("span", { children: [
          tr("2. Tap ", "2. Коли з’явиться "), model, tr(" when it appears", ", натисніть на назву моделі"),
        ] }),
      ],
      [
        tr("Test dictation", "Перевірте диктування"),
        jsxs("span", { children: tr(
          ["Make sure ", ready, " appears below ", model, " along with your computer’s name"],
          ["Переконайтеся, що під ", model, " є напис ", ready, " з назвою вашого ПК"],
        ) }),
        tr("You’re all set. Open a chat, tap the microphone and try dictating",
           "Готово, тепер відкрийте чат, натисніть на мікрофон і перевірте, як працює диктування"),
        tr("Transcription starts only after you stop recording",
           "Розпізнавання почнеться лише після того, як ви зупините запис"),
      ],
    ];
    const [title, ...paragraphs] = steps[step];
    const last = step === steps.length - 1;
    const count = tr(`Step ${step + 1} of ${steps.length}`, `Крок ${step + 1} з ${steps.length}`);
    const finish = () => {
      dialog.current.close();
      dismiss();
    };
    return jsxs("dialog", {
      ref: dialog,
      className: "cd-guide bg-background text-foreground border rounded-xl shadow-xl",
      "aria-labelledby": titleId,
      onClick: (event) => event.stopPropagation(),
      onCancel: (event) => {
        event.preventDefault();
        event.stopPropagation();
        finish();
      },
      onKeyDown: (event) => {
        event.stopPropagation();
        if (event.key === "ArrowLeft" && step) setStep(step - 1);
        if (event.key === "ArrowRight" && !last) setStep(step + 1);
      },
      children: [
        jsx("style", { children: `
          .cd-guide { margin:auto; width:min(712px,94vw); max-height:94dvh; padding:20px; overflow:auto }
          .cd-guide::backdrop { background:#0009 }
          .cd-guide header,.cd-guide footer { display:flex; align-items:center; justify-content:space-between; gap:12px }
          .cd-guide header { padding-bottom:14px; margin-bottom:18px }
          .cd-guide button { cursor:pointer; border-radius:9px; padding:8px 13px; font-size:14px }
          .cd-guide button:hover { background-color:#947aff22 }
          .cd-guide button:focus-visible { outline:2px solid #917aff; outline-offset:2px }
          .cd-guide main { display:grid; grid-template-columns:min(245px,36dvh) 1fr; align-items:center; gap:28px }
          .cd-guide img { width:100%; border-radius:22px; outline:1px solid #8885 }
          .cd-guide h3 { font-size:24px; line-height:1.2; font-weight:600; letter-spacing:-.5px }
          .cd-guide p { margin-top:14px; line-height:1.6; text-wrap:pretty }
          .cd-guide nav { display:flex; gap:5px; margin:4px 0 15px }
          .cd-guide nav button { flex:1; padding:10px 0 }
          .cd-guide nav span { display:block; height:4px; border-radius:4px }
          .cd-guide footer { margin-top:24px }
          @media(max-width:580px) {
            .cd-guide { padding:14px }
            .cd-guide main { grid-template-columns:1fr; gap:14px }
            .cd-guide img { width:min(170px,39dvh); margin:auto }
            .cd-guide h3 { font-size:20px }
          }` }),
        jsxs("header", { className: "border-b", children: [
          jsx("h2", { id: titleId, className: "font-semibold", children: tr("Phone Dictation", "Диктування з телефона") }),
          jsx("button", { className: "border", onClick: finish, children: tr("Back to settings", "До налаштувань") }),
        ] }),
        jsxs("main", { children: [
          jsx("img", { src: phoneImages[step], alt: title, width: 589, height: 1280, style: { height: "auto" } }),
          jsxs("div", { children: [
            jsx("small", { className: "text-muted-foreground uppercase tracking-wider", children: count }),
            jsx("nav", {
              "aria-label": tr("Setup steps", "Кроки налаштування"),
              children: steps.map(([label], i) => jsx("button", {
                "aria-label": label,
                "aria-current": i === step ? "step" : undefined,
                onClick: () => setStep(i),
                children: jsx("span", { style: { background: i <= step ? "#9278ff" : "var(--border)" } }),
              }, i)),
            }),
            jsxs("div", { "aria-live": "polite", "aria-atomic": true, children: [
              jsx("h3", { children: title }),
              paragraphs.map((children, i) => jsx("p", { children }, i)),
            ] }),
            jsxs("footer", { children: [
              jsx("button", { className: "border", onClick: step ? () => setStep(step - 1) : finish,
                children: step ? tr("← Back", "← Назад") : tr("Close", "Закрити") }),
              jsx("button", { style: { background: "#5944db", color: "white", paddingInline: 20 },
                onClick: last ? finish : () => setStep(step + 1),
                children: last ? tr("Done ✓", "Готово ✓") : tr("Next →", "Далі →") }),
            ] }),
          ] }),
        ] }),
      ],
    });
  };
}
