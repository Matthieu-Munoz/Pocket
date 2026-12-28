function example(c) {
  const {
    el,
    q,
    all,
    show,
    center,
    motion,
    enter,
    fade,
    ink,
    pop,
    spin,
    script,
    click,
    wait,
    after,
    spec,
    synthetic,
  } = c;
  const id = spec.id,
    act = (fn, sel = "button") => (q(sel).onclick = fn);
  let state = false,
    index = 0,
    version = 0;
  const once = (ms = 1350) => script("button", ms),
    twice = (gap = 800) => script("button", gap, "button", 850);
  const primary = (text, cls = "") => base(text, cls);
  const label = (title, placeholder = "", val = "") =>
    '<label class="field">' +
    title +
    '<span><input aria-label="' +
    title +
    '" placeholder="' +
    placeholder +
    '" value="' +
    val +
    '" autocomplete="off"></span></label>';
  const slide = (n, dir = 1) =>
    motion(
      n,
      [
        { opacity: 0, translate: 30 * dir + "px 0" },
        { opacity: 1, translate: "0 0" },
      ],
      "medium",
    );

  switch (id) {
    case "press":
      center(primary('Enregistrer<i class="sheen"></i>'));
      act(() =>
        motion(
          q(".sheen"),
          [{ left: "-42%" }, { left: "114%" }],
          "fade",
          synthetic() ? 90 : 0,
          310,
        ),
      );
      return once();
    case "add": {
      center(fab());
      act(() => {
        const n = q("button");
        motion(
          q(".rim"),
          [{ translate: "0 0" }, { translate: "0 -4px" }, { translate: "0 0" }],
          "fast",
          0,
          300,
        );
        motion(
          q(".sym"),
          [
            { rotate: "0deg", scale: 1 },
            { rotate: "45deg", scale: 0.74 },
            { rotate: "90deg", scale: 1 },
          ],
          "medium",
        );
        if (!reduced)
          motion(
            n,
            [
              { scale: 1 },
              { scale: 0.96, offset: 0.19 },
              { scale: 1.07, offset: 0.53 },
              { scale: 1 },
            ],
            "spin",
            0,
            420,
          );
      });
      return once();
    }
    case "save": {
      center(
        base(
          '<span class="saveGlyph">' +
            I("check") +
            '</span><span class="saveLabel">Valider</span>',
          "secondary",
          'style="min-width:151px"',
        ),
      );
      act(() => {
        const g = q(".saveGlyph"),
          b = q("button");
        const seq = ++version;
        b.classList.remove("secondary");
        g.innerHTML = tick;
        q(".saveLabel").textContent = "Validé";
        ink(q("path"));
        pop(g);
        motion(
          b,
          [
            { boxShadow: "0 0 0 0 #3a47e784" },
            { boxShadow: "0 0 0 12px #3a47e700" },
          ],
          "medium",
        );
        after(1150, () => {
          if (version !== seq) return;
          b.classList.add("secondary");
          g.innerHTML = I("check");
          q(".saveLabel").textContent = "Valider";
          c.soften(g);
        });
      });
      return once(1850);
    }
    case "next":
      center(primary("Continuer" + I("arrow_forward", 20), "secondary"));
      act(() => {
        const n = q(".sym"),
          from = getComputedStyle(n).translate;
        n.getAnimations().forEach((a) => a.cancel());
        const a = motion(
          n,
          [
            { translate: from },
            { translate: "7px 0" },
            { translate: n.style.translate || "0px 0" },
          ],
          "medium",
        );
        a.isSettle = true;
      });
      q("button").onpointerenter = (e) => {
        if (!reduced && e.pointerType === "mouse")
          c.settle(q(".sym"), { translate: "4px 0" }, "fast");
      };
      q("button").onpointerleave = () =>
        c.settle(q(".sym"), { translate: "0px 0" }, "fast");
      return once();
    case "pending":
    case "download":
    case "retry": {
      const retry = id === "retry",
        download = id === "download";
      const text = retry
        ? "Réessayer"
        : download
          ? "Exporter en CSV"
          : "Exporter en JSON";
      const symbol = I(retry ? "autorenew" : "download", 19);
      show(
        (retry ? '<p class="error">L’export n’a pas abouti.</p>' : "") +
          primary(
            '<span class="symbol">' +
              symbol +
              '</span><span class="actionLabel">' +
              text +
              "</span>",
          ),
        "stack mid",
      );
      const b = q("button"),
        g = q(".symbol"),
        t = q(".actionLabel");
      act(async () => {
        if (b.disabled) return;
        b.disabled = true;
        b.setAttribute("aria-busy", "true");
        if (retry) {
          q("p").setAttribute("aria-hidden", "true");
          c.settle(q("p"), { opacity: "0" }, "exit");
        }
        if (!(await wait(300))) return;
        t.textContent = "Préparation…";
        c.soften(t);
        g.innerHTML = '<i class="spinner"></i>';
        spin(q(".spinner"));
        if (!(await wait(1000))) return;
        g.innerHTML = tick;
        ink(q("path"));
        t.textContent = "Export prêt";
        c.soften(t);
        b.removeAttribute("aria-busy");
        b.classList.add("confirmed");
        if (!(await wait(900))) return;
        b.disabled = false;
        b.classList.remove("confirmed");
        g.innerHTML = symbol;
        t.textContent = text;
        c.soften(t);
        c.soften(g);
      });
      return once(2750);
    }
    case "disabled":
      show(
        base("Enregistrer", "", "disabled") +
          btn(
            I("cloud_off", 17) + "Disponible en ligne",
            "text",
            'aria-pressed="false"',
          ),
        "stack mid",
      );
      act(() => {
        state = !state;
        q(".base").disabled = !state;
        const b = q(".text");
        b.innerHTML =
          I(state ? "cloud" : "cloud_off", 17) +
          (state ? "En ligne" : "Disponible en ligne");
        b.setAttribute("aria-pressed", state);
        c.soften(b);
      }, ".text");
      act(() => click(".text"), ".base");
      return script(".text", 1050, ".text", 700);
    case "tick": {
      center(
        btn(
          '<svg viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle class="ringBase" cx="22" cy="22" r="18" opacity=".22"/><circle cx="22" cy="22" r="18" pathLength="1" transform="rotate(-82 22 22)"/><path d="M13 22l6 6 12-13" pathLength="1"/></svg>',
          "sampleIcon circle",
          'aria-label="Confirmer" aria-pressed="true"',
        ),
      );
      state = true;
      q("button").classList.add("green");
      const change = (to) => {
        state = to;
        q("button").setAttribute("aria-pressed", state);
        q("button").classList.toggle("green", state);
        const path = q("path"),
          ring = q("circle:not(.ringBase)");
        for (const n of [path, ring]) {
          n.style.strokeDasharray = "1";
          c.settle(
            n,
            { strokeDashoffset: state ? "0" : "1", opacity: state ? "1" : "0" },
            "fade",
            state ? (n === path ? 116 : 0) : n === ring ? 90 : 0,
          );
        }
      };
      act(() => change(!state));
      return script("button", 500, "button", 1250);
    }
    case "visibility": {
      center(
        btn(
          '<svg viewBox="0 0 44 44" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M3 22Q22-6 41 22Q22 50 3 22Z"/><circle cx="22" cy="22" r="6"/><path class="slash" d="M7 6L37 38" opacity="0" pathLength="1"/></svg>',
          "sampleIcon circle",
          'aria-label="Masquer" aria-pressed="false"',
        ),
      );
      act(() => {
        state = !state;
        const b = q("button"),
          s = q(".slash");
        b.setAttribute("aria-label", state ? "Afficher" : "Masquer");
        b.setAttribute("aria-pressed", state);
        c.settle(
          s,
          { strokeDashoffset: state ? "0" : "1", opacity: state ? "1" : "0" },
          "fast",
        );
        const eye = q("svg"),
          start = getComputedStyle(eye).scale;
        eye.getAnimations().forEach((a) => a.cancel());
        if (!reduced)
          motion(
            eye,
            [{ scale: start }, { scale: "1 .35" }, { scale: "1 1" }],
            "medium",
          );
      });
      return twice(950);
    }
    case "sync":
      center(
        btn(I("sync", 37), "sampleIcon circle", 'aria-label="Synchroniser"'),
      );
      act(async () => {
        const n = q("button");
        if (n.hasAttribute("aria-busy")) return;
        n.setAttribute("aria-busy", "true");
        const seq = ++version;
        n.innerHTML = I("sync", 37);
        spin(q(".sym"));
        n.setAttribute("aria-label", "Synchronisation…");
        if (!(await wait(1000)) || version !== seq) return;
        n.innerHTML = I("cloud", 36);
        c.soften(q(".sym"));
        n.removeAttribute("aria-busy");
        n.setAttribute("aria-label", "Synchronisé. Synchroniser à nouveau");
      });
      return once(2000);
    case "expand":
    case "banner":
    case "empty":
    case "auto":
    case "arrival":
    case "skeleton":
    case "insert":
    case "remove":
    case "filter":
    case "highlight":
    case "reorder":
      return lists(c);
    case "star": {
      center(
        btn(
          '<svg viewBox="0 0 52 52" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="3"><path class="pouch" d="M6 17Q6 13 10 13L42 11Q46 11 46 15V26A20 20 0 0 1 6 26Z"/><path class="lid" d="M8 7L43 5" stroke-linecap="round" stroke-width="4"/><path class="star" d="M26 17L29 24 37 25 31 30 33 38 26 34 19 38 21 30 15 25 23 24Z" stroke-width="2.5"/></svg>',
          "sampleIcon circle",
          'aria-label="Afficher le compte sur l’accueil" aria-pressed="false"',
        ),
      );
      act(() => {
        state = !state;
        const star = q(".star"),
          n = q(".pouch"),
          color = state ? "#ffe255" : "currentColor";
        q("button").setAttribute("aria-pressed", state);
        n.style.fill = state ? "#3a47e7" : "transparent";
        n.style.stroke = state ? "#3a47e7" : "currentColor";
        star.style.fill = state ? color : "transparent";
        star.style.stroke = color;
        q(".lid").style.stroke = color;
        star.style.transformOrigin = "center";
        star.style.transformBox = "fill-box";
        c.soften(n);
        motion(
          star,
          [
            { scale: 0.8, rotate: state ? "-12deg" : "10deg" },
            { scale: 1, rotate: "0deg" },
          ],
          "fast",
        );
      });
      return twice(1100);
    }
    case "badge":
      center(
        btn(
          I("account_balance_wallet", 34) + '<span class="dotCount">1</span>',
          "sampleIcon circle",
          'aria-label="1 virement à faire"',
        ),
      );
      act(() => {
        const n = q(".dotCount");
        index = (index + 1) % 3;
        n.hidden = index === 2;
        n.textContent = index + 1;
        if (!n.hidden) {
          if (index) c.soften(n);
          else pop(n);
        }
        q("button").setAttribute(
          "aria-label",
          n.hidden ? "Aucun virement" : index + 1 + " à faire",
        );
      });
      return script("button", 560, "button", 500, "button", 950);
    case "focus":
    case "tooltip": {
      const hint = id === "tooltip";
      center(
        hint
          ? round("settings", "Réglages")
          : round("edit", "Modifier") +
              round("archive", "Archiver") +
              round("delete", "Supprimer"),
      );
      const flash = (b) => {
        if (!hint) {
          b.classList.add("showFocus");
          motion(
            b,
            [{ outlineOffset: "0px" }, { outlineOffset: "4px" }],
            "fast",
          );
          return;
        }
        if (q(".hint")) return;
        b.insertAdjacentHTML("beforeend", '<span class="hint">Réglages</span>');
        motion(
          q(".hint"),
          [
            { scale: 0.88, opacity: 0 },
            { scale: 1, opacity: 1 },
          ],
          "fx",
        );
      };
      const clear = () => {
        q(".hint")?.remove();
        all("button").forEach((b) => b.classList.remove("showFocus"));
      };
      for (const b of all("button")) {
        b.onfocus = () => flash(b);
        b.onblur = clear;
        b.onclick = () => {
          flash(b);
          const marker = q(".hint");
          after(1200, () => {
            if (
              marker === q(".hint") &&
              !b.matches(":focus-visible") &&
              !b.matches(":hover")
            )
              clear();
          });
        };
        if (hint) {
          b.onpointerenter = () => flash(b);
          b.onpointerleave = () => {
            if (!b.matches(":focus-visible")) clear();
          };
        }
        b.onkeydown = (e) => {
          if (e.key === "Escape") clear();
        };
      }
      return script(
        ...all("button").flatMap((b) => [
          () => flash(b),
          hint ? 1100 : 480,
          clear,
        ]),
        500,
      );
    }
    case "toggle": {
      center(
        btn(
          '<span class="thumb">' + I("check", 18) + "</span>",
          "switch pill",
          'role="switch" aria-label="Rappels" aria-checked="true"',
        ),
      );
      const b = q("button"),
        thumb = q(".thumb");
      let travel;
      act(() => {
        const from = getComputedStyle(thumb).transform;
        travel?.cancel();
        const active = b.getAttribute("aria-checked") !== "true";
        b.setAttribute("aria-checked", active);
        if (!reduced)
          travel = motion(
            thumb,
            [
              { transform: from },
              { transform: getComputedStyle(thumb).transform },
            ],
            "fast",
          );
        if (active) fade(q(".sym"));
      });
      return twice();
    }

    case "check":
      center(
        btn(
          '<span class="checkBox">' + tick + "</span> Téléphone",
          "box choice",
          'role="checkbox" aria-checked="false"',
        ),
      );
      act(() => {
        state = !state;
        q("button").setAttribute("aria-checked", state);
        if (state) ink(q("path"));
      });
      return once();
    case "segment":
      show("", "segment");
      return selectionTrack(c, el, ["Lignes", "À venir"]);
    case "radio":
    case "chip":
    case "picker": {
      const radio = id === "radio",
        chip = id === "chip",
        choices = radio
          ? ["Le 1er", "Le 5"]
          : chip
            ? ["Courses", "Sorties"]
            : ["shopping_cart", "restaurant", "local_cafe", "bakery_dining"];
      center(
        choices
          .map((v, i) =>
            btn(
              (radio
                ? '<span class="radioDot"><i></i></span>'
                : chip
                  ? "<span></span>"
                  : "") + (radio || chip ? v : I(v)),
              radio ? "choice" : chip ? "chip" : "round circle",
              (!chip && !radio
                ? 'aria-label="' +
                  ["Courses", "Restaurant", "Café", "Boulangerie"][i] +
                  '" '
                : "") + (radio ? 'role="radio"' : ""),
            ),
          )
          .join(""),
      );
      if (radio) {
        el.setAttribute("role", "radiogroup");
        el.setAttribute("aria-label", "Début du mois");
      }
      const list = all("button");
      function choose(k, first = false) {
        list.forEach((b, i) => {
          const yes = chip
            ? first
              ? i === 0
              : k === i
                ? b.getAttribute("aria-pressed") !== "true"
                : b.getAttribute("aria-pressed") === "true"
            : i === k;
          b.setAttribute(radio ? "aria-checked" : "aria-pressed", yes);
          if (chip)
            $("span", b).innerHTML = yes
              ? I("check", 17)
              : I(i ? "local_bar" : "shopping_cart", 17);
          if (!chip && !radio) {
            b.classList.toggle("showFocus", yes);
            b.classList.toggle("green", yes);
          }
          if (radio) {
            const dot = $("i", b),
              scale = yes ? "1" : "0";
            if (first) dot.style.scale = scale;
            else c.settle(dot, { scale }, yes ? "fast" : "exit");
          } else if (!first && i === k) c.soften($(".sym", b));
        });
      }
      list.forEach((b, i) => {
        b.onclick = () => choose(i);
        b.onkeydown = (e) => {
          if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
            e.preventDefault();
            const n =
              list[
                (i + (e.key === "ArrowRight" ? 1 : -1) + list.length) %
                  list.length
              ];
            n.focus();
            n.click();
          }
        };
      });
      choose(0, true);
      return script(
        () => click(list[1]),
        700,
        () => click(list[0]),
        780,
      );
    }
    case "field":
    case "validate":
    case "search": {
      const search = id === "search",
        validation = id === "validate";
      show(
        label(
          search ? "C’était quoi ?" : validation ? "Montant" : "Nom",
          search ? "Rechercher…" : validation ? "0,00 €" : "Nom de la poche",
        ) +
          (search
            ? '<div class="stack matches"></div>'
            : validation
              ? '<p class="error validationMessage" role="status"></p>' +
                primary('<span class="validationFace">Suivant</span>')
              : " "),
        "stack",
      );
      const input = q("input"),
        container = q(".field>span"),
        wrap = q(".field");
      container.insertAdjacentHTML(
        "beforeend",
        round("close", "Effacer", "clear"),
      );
      const clear = q(".clear");
      clear.style.cssText = "width:25px;height:25px";
      function update(initial = false) {
        clear.style.visibility = input.value ? "visible" : "hidden";
        if (validation) {
          q(".error").textContent = "";
          input.removeAttribute("aria-invalid");
          q(".validationFace .tickSvg")?.remove();
        }
        if (!search) return;
        const names = ["Carrefour", "Courses", "Boulangerie"],
          matches = names.filter((s) =>
            normalize(s).includes(normalize(input.value)),
          );
        const result = q(".matches");
        if (initial === true) {
          result.innerHTML =
            names
              .map((v) =>
                btn(
                  I(
                    v === "Boulangerie" ? "bakery_dining" : "shopping_cart",
                    18,
                  ) + v,
                  "menuRow",
                ),
              )
              .join("") + "<small hidden>Aucun résultat</small>";
          all(".matches button").forEach(
            (b, i) =>
              (b.onclick = () => {
                input.value = names[i];
                update();
              }),
          );
        }
        let pos = 0;
        all(".matches button").forEach((b, i) => {
          const visible = matches.includes(names[i]);
          const y = visible ? pos++ * 44 : parseFloat(b.style.top) || 0;
          b.inert = !visible;
          const style = { top: y + "px", opacity: visible ? "1" : "0" };
          if (initial === true) Object.assign(b.style, style);
          else
            c.settle(b, style, visible ? "standard" : "fx", visible ? 85 : 0);
        });
        q(".matches small").hidden = !!pos;
      }
      update(true);
      input.oninput = update;
      input.onkeydown = (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          click(validation ? ".base" : ".matches button:not([inert])");
        }
      };
      clear.onclick = (e) => {
        e.preventDefault();
        input.value = "";
        update();
        if (!synthetic()) input.focus({ preventScroll: true });
      };
      const type = (s) => () => {
        input.value = s;
        update();
      };
      if (validation) {
        input.inputMode = "decimal";
        act(() => {
          const text = input.value.trim().replace(",", ".");
          const validAmount = /^\d{1,5}(?:\.\d{0,2})?$/.test(text);
          const ok = validAmount && Number(text) > 0;
          input.setAttribute("aria-invalid", !ok);
          q(".error").textContent = ok
            ? ""
            : !text
              ? "Indique un montant"
              : validAmount
                ? "Le montant doit être supérieur à 0"
                : "Montant non valide";
          const target = q(".validationFace");
          target.querySelector("svg")?.remove();
          if (ok) {
            target.insertAdjacentHTML("afterbegin", tick);
            ink(q(".validationFace path"));
          } else enter(q(".error"), 3);
        }, ".base");
        return script(".base", 950, type("4,20"), 450, ".base", 1050);
      }
      return script(
        () => {
          wrap.classList.add("focusing");
        },
        300,
        type(search ? "C" : "V"),
        250,
        type(search ? "Co" : "Voy"),
        250,
        type(search ? "Cou" : "Voyage"),
        750,
        () => wrap.classList.remove("focusing"),
        550,
      );
    }
    case "keypad":
      return amountPad(c);
    case "select":
    case "months":
    case "menu":
    case "sheet":
    case "dialog":
      return overlay(c);
    case "calendar": {
      show(
        box(
          '<b>Décembre 2026</b><div class="dateRow">' +
            [8, 9, 10, 11, 12]
              .map((i) =>
                btn(i, "round circle", 'aria-pressed="' + (i === 10) + '"'),
              )
              .join("") +
            "</div>",
          "stack",
        ),
      );
      all("button").forEach(
        (b) =>
          (b.onclick = () => {
            all("button").forEach((m) =>
              m.setAttribute("aria-pressed", b === m),
            );
            if (!reduced) motion(b, [{ scale: 0.92 }, { scale: 1 }], "fast");
          }),
      );
      return script(
        () => click(all("button")[3]),
        750,
        () => click(all("button")[4]),
        850,
      );
    }
    case "time":
      center(
        round("expand_less", "Avancer") +
          '<b class="digits">18 h <span>30</span></b>' +
          round("expand_more", "Reculer"),
      );
      index = 30;
      all("button").forEach(
        (b, i) =>
          (b.onclick = () => {
            index = (index + (i ? 55 : 5)) % 60;
            q("b span").textContent = String(index).padStart(2, "0");
            enter(q("b span"), i ? -9 : 9);
          }),
      );
      return script("button", 550, "button", 650, "button:last-child", 900);
    case "snack": {
      function build() {
        show(
          state
            ? snack("Dépense supprimée")
            : box(
                '<div class="row spread">' +
                  food() +
                  round("delete", "Supprimer") +
                  "</div>",
              ),
        );
        act(() => {
          if (version) return;
          version = 1;
          c.depart(el.firstElementChild).onfinish = () => {
            state = !state;
            version = 0;
            build();
            enter(el.firstElementChild, state ? 16 : 6);
          };
        });
      }
      build();
      return twice(1300);
    }
    case "pocketPages":
      return pocketPages(c);
    case "headerQuiet":
      return compactHeader(c, true);
    case "holdAdd":
      return secondAction(c);
    case "slip":
      return slipStack(c);
    case "pocketClose":
      return pocketClose(c);
    case "objectPress":
      return objectPress(c);
    case "readDay":
      return readDay(c);
    case "laterLevel":
      return laterLevel(c);
    case "lineOpen":
      return spendingLine(c);
    case "pager":
    case "dock":
    case "rail":
    case "header":
    case "detail":
    case "month":
    case "now":
    case "back":
      return navigation(c);
    case "readMonth":
    case "monthMarker":
    case "trialCost": {
      const trial = id === "trialCost",
        marker = id === "monthMarker";
      show(
        box(
          '<b>31,98 €</b><div style="display:flex;position:relative;align-items:end;gap:4px;height:68px">' +
            [30, 50, 45, 38]
              .map(
                (h) =>
                  '<span style="height:' +
                  h +
                  'px;background:var(--yellow);flex:1;display:grid;align-items:end"><i style="background:var(--ink);height:100%"></i></span>',
              )
              .join("") +
            '<div class="cursor" style="position:absolute;inset:0 auto 0 0;width:25%;outline:2px solid currentColor"></div></div>' +
            btn(trial ? "Tester sans" : "Lire mars", "chip"),
          "stack",
        ),
      );
      q(".cursor").hidden = !marker;
      let value = 3198;
      act(() => {
        state = !state;
        const turn = ++version,
          from = value,
          to = state ? (trial ? 1849 : 5947) : 3198;
        q("button").textContent = state
          ? "Revenir"
          : trial
            ? "Tester sans"
            : "Lire mars";
        function change(node, prop, end) {
          const start = getComputedStyle(node)[prop];
          node.getAnimations().forEach((a) => a.cancel());
          node.style[prop] = end;
          if (!reduced)
            motion(
              node,
              [{ [prop]: start }, { [prop]: end }],
              trial ? "sheet" : "standard",
            );
        }
        if (marker) change(q(".cursor"), "left", state ? "50%" : "0%");
        else
          all("i").forEach((el, i) =>
            trial
              ? change(el, "height", state ? "60%" : "100%")
              : change(el, "opacity", state && i !== 2 ? "0.35" : "1"),
          );
        function paint(n) {
          value = n;
          q("b").textContent = money(n);
        }
        if (!trial || reduced) return paint(to);
        for (let i = 1; i <= 24; i++)
          after((T.plan * i) / 24, () => {
            if (version === turn)
              paint(Math.round(from + ((to - from) * i) / 24));
          });
      });
      return twice();
    }
    case "activityTotal":
    case "planPreview":
    case "planSave": {
      const activity = id === "activityTotal";
      const draft = id === "planPreview" || activity;
      const action = activity
        ? "Chercher Léa"
        : draft
          ? "Modifier"
          : "Enregistrer";
      show(
        box(
          (activity
            ? '<div class="row spread">Dépensé<b class="num">294,70 €</b></div>'
            : '<div class="row spread">Marge prévue<b class="pencil num">552,35 €</b></div>') +
            '<div style="background:var(--yellow);border-radius:8px;overflow:hidden"><div class="share" style="height:28px;width:78%;background:var(--ink)"></div></div>' +
            (activity
              ? '<div class="row spread line">Recherche<span>Tous</span></div>'
              : '<div class="row spread line">Loyer<span>780 €</span></div>') +
            btn(action, "chip"),
          "stack",
        ),
      );
      let value = activity ? 29470 : 55235;
      act(() => {
        state = !state;
        const turn = ++version,
          from = value,
          to = activity ? (state ? 17000 : 29470) : state ? 43235 : 55235;
        const bar = q(".share"),
          start = getComputedStyle(bar).width;
        bar.getAnimations().forEach((a) => a.cancel());
        bar.style.width = state ? (activity ? "53%" : "83%") : "78%";
        q(".line span").textContent = activity
          ? state
            ? "Léa"
            : "Tous"
          : state
            ? "900 €"
            : "780 €";
        q("button").textContent = state ? "Annuler" : action;
        const paint = (n) => {
          value = n;
          q("b").textContent = money(n);
        };
        if (reduced) return paint(to);
        const ms = T.plan;
        motion(
          bar,
          [{ width: start }, { width: bar.style.width }],
          "sheet",
          0,
          ms,
        );
        if (!draft && state)
          motion(
            q(".line"),
            [
              { outline: "2px solid currentColor" },
              { outline: "2px solid transparent" },
            ],
            "fade",
            0,
            ms,
          );
        for (let i = 1; i <= 24; i++)
          after((ms * i) / 24, () => {
            if (turn === version)
              paint(Math.round(from + ((to - from) * i) / 24));
          });
      });
      return twice();
    }
    case "balance":
    case "ink":
    case "amount":
    case "bar":
    case "over":
    case "instalment":
    case "chart":
    case "year":
    case "quiet":
      return finance(c);
    case "swipe":
      return swipeExample(c, false);
    case "tourPay":
    case "tourColour":
    case "tourStep":
    case "tourEmpty":
    case "usualBar":
      return onboarding(c);
    default:
      return statusExample(c);
  }
}
// The first-run tour and setup's plan, on their example month.
function onboarding(c) {
  const {
    show,
    q,
    all,
    motion,
    settle,
    depart,
    fade,
    script,
    after,
    on,
    spec,
  } = c;
  const { id } = spec;
  const euros = (v) => money(v * 100).replace(",00", "");
  const pocket = (value, label = "Reste à dépenser") =>
    '<div class="tourPocket"><small>' +
    label +
    '</small><b class="num"><i></i><span>' +
    euros(value) +
    "</span></b></div>";
  const line = (name, icon, amount, color, width = 0) =>
    '<button class="tourLine" style="--c:' +
    color +
    '"><i style="width:' +
    width +
    '%"></i>' +
    I(icon, 20) +
    "<span>" +
    name +
    '</span><em class="num">' +
    euros(amount) +
    "</em></button>";
  // The figure steps to its value; the clock is the shared one.
  let shown = 0,
    count = 0;
  const figure = (to) => {
    const seq = ++count,
      from = shown,
      node = q(".tourPocket span");
    const put = (v) => {
      shown = v;
      node.textContent = euros(v);
    };
    if (reduced) return put(to);
    for (let k = 1; k <= 8; k++)
      after(k * 40, () => {
        if (seq === count)
          put(Math.round(from + (to - from) * (1 - (1 - k / 8) ** 3)));
      });
  };

  if (id === "tourPay") {
    show(
      '<div class="tourMouth"><button class="tourSlip">' +
        I("payments", 20) +
        '<span>Salaire</span><b class="num">2 000 €</b></button></div>' +
        pocket(0, "Dans ta poche"),
      "tour",
    );
    const slip = q(".tourSlip"),
      dry = q(".tourPocket b i");
    dry.style.scale = "0 1";
    q(".tourPocket").classList.add("dry");
    let start = null,
      y = 0,
      dragged = false,
      gone = false;
    const into = () => {
      if (gone) return;
      gone = true;
      const done = () => {
        slip.style.visibility = "hidden";
        q(".tourPocket").classList.remove("dry");
        settle(dry, { scale: "1 1" });
        figure(2000);
      };
      if (reduced) return done();
      motion(
        slip,
        [{ translate: "0 " + y + "px" }, { translate: "0 130px" }],
        "exit",
        0,
        spec.durationMs,
      ).finished.then(done, () => {});
    };
    slip.onpointerdown = (e) => {
      start = e.clientY;
      dragged = false;
      slip.setPointerCapture(e.pointerId);
    };
    slip.onpointermove = (e) => {
      if (start === null) return;
      y = Math.max(-6, Math.min(110, e.clientY - start));
      dragged ||= Math.abs(y) > 5;
      slip.style.translate = "0 " + y + "px";
    };
    const release = (e) => {
      if (start === null) return;
      start = null;
      if (dragged && y > 38 && e.type === "pointerup") into();
      else if (dragged) settle(slip, { translate: "0 0px" });
      if (!gone) y = 0;
    };
    slip.onpointerup = slip.onpointercancel = release;
    slip.onclick = () => {
      if (!dragged) into();
      dragged = false;
    };
    return script(".tourSlip", 1500);
  }

  if (id === "tourColour" || id === "tourStep") {
    const step = id === "tourStep";
    const lines = step
      ? [
          ["Loyer", "home", 780, "#ccd3e6"],
          ["Courses", "shopping_cart", 320, "#b9e6d0"],
          ["Sorties", "local_bar", 100, "#ffd3b0"],
        ]
      : [
          ["Courses", "shopping_cart", 320, "#b9e6d0"],
          ["Sorties", "local_bar", 100, "#ffd3b0"],
        ];
    show(
      (step ? '<b class="tourSay">Colorie ce qui est prévu.</b>' : "") +
        pocket(step ? 600 : 1020, step ? undefined : "Dans ta poche") +
        '<div class="tourLines">' +
        lines.map((l) => line(...l, step ? 100 : 0)).join("") +
        "</div>" +
        (step ? btn("Continuer", "chip tourNext") : ""),
      "tour",
    );
    shown = step ? 600 : 1020;
    if (step) {
      let second = false;
      q(".tourNext").onclick = () => {
        second = !second;
        const say = q(".tourSay"),
          rent = q(".tourLine");
        say.textContent = second
          ? "Tu achètes quelque chose ? Note-le."
          : "Colorie ce qui est prévu.";
        q(".tourNext").textContent = second ? "Retour" : "Continuer";
        if (!reduced) fade(say);
        rent.disabled = second;
        if (second && !reduced)
          depart(rent, { translate: "0 -6px" })?.finished.then(
            () => (rent.style.visibility = "hidden"),
            () => {},
          );
        else {
          rent.getAnimations().forEach((a) => a.cancel());
          rent.style.visibility = second ? "hidden" : "visible";
        }
      };
      return script(".tourNext", 1300, ".tourNext", 900);
    }
    let left = 1020;
    all(".tourLine").forEach((b, i) => {
      const amount = lines[i][2],
        ink = $("i", b);
      let from = null,
        part = 0,
        dragged = false,
        full = false;
      const fill = () => {
        if (full) return;
        full = true;
        left -= amount;
        settle(ink, { width: "100%" });
        figure(left);
        if (left === 600)
          q(".tourPocket small").textContent = "Reste à dépenser";
      };
      b.onpointerdown = (e) => {
        if (full) return;
        from = e.clientX;
        dragged = false;
        b.setPointerCapture(e.pointerId);
      };
      b.onpointermove = (e) => {
        if (from === null) return;
        dragged ||= Math.abs(e.clientX - from) > 5;
        if (!dragged) return;
        const r = b.getBoundingClientRect();
        part = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        ink.style.width = part * 100 + "%";
        count++;
        shown = Math.round(left - amount * part);
        q(".tourPocket span").textContent = euros(shown);
      };
      b.onpointerup = b.onpointercancel = (e) => {
        if (from === null) return;
        from = null;
        if (!dragged) return;
        if (part > 1 / 3 && e.type === "pointerup") return fill();
        settle(ink, { width: "0%" });
        figure(left);
      };
      b.onclick = () => {
        if (!dragged) fill();
        dragged = false;
      };
    });
    return script(
      () => all(".tourLine")[0].click(),
      900,
      () => all(".tourLine")[1].click(),
      1100,
    );
  }

  if (id === "tourEmpty") {
    show(pocket(600, "Dans ta poche") + btn("À toi", "chip tourNext"), "tour");
    shown = 600;
    let empty = false;
    q(".tourNext").onclick = () => {
      empty = !empty;
      q(".tourNext").textContent = empty ? "Revoir" : "À toi";
      q(".tourPocket").classList.toggle("dry", empty);
      settle(q(".tourPocket b i"), { scale: empty ? "0 1" : "1 1" });
      figure(empty ? 0 : 600);
    };
    return script(".tourNext", 1500);
  }

  show(
    '<div class="tourLines">' +
      line("Loyer", "home", 780, "#ccd3e6", 100) +
      "</div>" +
      '<div class="row">' +
      btn(I("shopping_cart", 20) + "Courses", "chip tourAdd") +
      btn(I("local_bar", 20) + "Sorties", "chip tourAdd") +
      "</div>",
    "tour",
  );
  const usual = [
    ["Courses", "shopping_cart", 320, "#b9e6d0"],
    ["Sorties", "local_bar", 100, "#ffd3b0"],
  ];
  all(".tourAdd").forEach((b, i) => {
    b.onclick = () => {
      b.remove();
      q(".tourLines").insertAdjacentHTML("beforeend", line(...usual[i]));
      const bar = q(".tourLines").lastElementChild;
      settle($("i", bar), {
        width: Math.max(12, (100 * usual[i][2]) / 780) + "%",
      });
      bar.focus({ preventScroll: true });
    };
  });
  return script(
    () => all(".tourAdd")[0]?.click(),
    900,
    () => all(".tourAdd")[0]?.click(),
    1100,
  );
}
function amountPad(c, go, initial = "") {
  const { show, q, all, script, enter, motion, valid } = c;
  let raw = initial;
  const entries = [
    "1",
    "2",
    "3",
    "back",
    "4",
    "5",
    "6",
    "go",
    "7",
    "8",
    "9",
    ",",
    "0",
    "00",
  ];
  show(
    (go
      ? '<div class="row spread">' +
        round("close", "Fermer", "cancel") +
        "<b>Nouvelle dépense</b><span></span></div>"
      : "") +
      '<div class="readout" role="status" aria-atomic="true"></div><div class="keypad">' +
      entries
        .map((k) =>
          btn(
            '<span class="keyFace">' +
              (k === "back"
                ? I("backspace", 20)
                : k === "go"
                  ? I("arrow_forward")
                  : k) +
              "</span>",
            "key " + k,
            'data-k="' +
              k +
              '"' +
              (k === "go"
                ? ' aria-label="Suivant"'
                : k === "back"
                  ? ' aria-label="Effacer"'
                  : ""),
          ),
        )
        .join("") +
      '</div><div class="error mid" role="status"></div>',
    "stack",
  );
  const read = q(".readout"),
    err = q(".error"),
    back = q("[data-k=back]");
  // Commit the accessible value immediately. A departing glyph paints at its
  // former position in a separate layer and never becomes part of that value.
  function draw(deleting = false) {
    const digits = raw || "0",
      old = all(".readout .glyph"),
      currency = q(".currency");
    const left = read.getBoundingClientRect().left;
    const rects = old.map((n) => n.getBoundingClientRect());
    const euroX = currency?.getBoundingClientRect().left;
    read.innerHTML =
      Array.from(digits, (ch) => '<span class="glyph">' + ch + "</span>").join(
        "",
      ) + '<span class="currency"> €</span>';
    err.textContent = "";
    if (!old.length || reduced) return;
    const shift = (n, x) => {
      const dx = x - n.getBoundingClientRect().left;
      if (Math.abs(dx) > 0.1)
        motion(n, [{ translate: dx + "px 0" }, { translate: "0px 0" }], "base");
    };
    all(".readout .glyph").forEach((n, i) => {
      if (old[i]?.textContent === n.textContent) shift(n, rects[i].left);
      else if (deleting) c.fade(n);
      else enter(n, 8);
    });
    shift(q(".currency"), euroX);
    if (deleting) {
      old.forEach((n, i) => {
        if (n.textContent === digits[i]) return;
        const out = document.createElement("span");
        out.className = "retiring";
        out.setAttribute("aria-hidden", "true");
        out.dataset.glyphOut = n.textContent;
        out.style.left = rects[i].left - left + "px";
        read.append(out);
        const a = motion(
          out,
          [
            { opacity: 0.9, translate: "0 0" },
            { opacity: 0, translate: "0 -13px" },
          ],
          "exit",
        );
        a.onfinish = () => out.remove();
      });
    }
  }
  draw();
  function press(k) {
    if (k === "go") {
      const [a, d = ""] = raw.split(","),
        value = Number(a) * 100 + Number(d.padEnd(2, "0"));
      if (value > 0) {
        if (go) go(value, raw);
        else {
          raw = a + "," + d.padEnd(2, "0");
          draw();
          enter(read, 4);
        }
      } else {
        err.textContent = raw
          ? "Le montant doit être supérieur à 0"
          : "Indique un montant";
        enter(err, 4);
      }
      return;
    }
    if (k === "back") {
      if (!raw) {
        err.textContent = "";
        return;
      }
      raw = raw.slice(0, -1);
      draw(true);
      return;
    }
    const next = (raw + k).replace(/^0+(?=\d)/, "").replace(/^,/, "0,");
    if (!/^\d{0,5}(,\d{0,2})?$/.test(next)) {
      err.textContent = "Montant non valide";
      return;
    }
    raw = next;
    draw();
  }
  // The hold threshold measures real contact time, independent of preview speed.
  let timer,
    ignoreClick = false;
  const stop = () => clearTimeout(timer);
  c.cleanup(stop);
  back.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    stop();
    ignoreClick = false;
    timer = setTimeout(() => {
      if (!valid() || !back.isConnected) return;
      ignoreClick = true;
      raw = "";
      draw(true);
    }, 520);
  };
  back.onpointerup = stop;
  back.onpointerleave = back.onpointercancel = () => {
    stop();
    ignoreClick = true;
  };
  back.oncontextmenu = (e) => e.preventDefault();
  all(".key").forEach(
    (b) =>
      (b.onclick = (e) => {
        if (b === back && ignoreClick && e.detail) {
          ignoreClick = false;
          return;
        }
        stop();
        press(b.dataset.k);
      }),
  );
  q(".keypad").onkeydown = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (/^[0-9.,]$/.test(e.key) || e.key === "Backspace") {
      e.preventDefault();
      press(e.key === "Backspace" ? "back" : e.key === "." ? "," : e.key);
    }
  };
  return script(
    '[data-k="4"]',
    225,
    '[data-k=","]',
    210,
    '[data-k="2"]',
    210,
    '[data-k="0"]',
    580,
    "[data-k=back]",
    350,
    '[data-k="0"]',
    850,
  );
}

function overlay(c) {
  const {
    q,
    el,
    show,
    center,
    motion,
    enter,
    fade,
    script,
    click,
    after,
    synthetic,
    spec: { id },
  } = c;
  let open = false,
    leaving = false,
    selected = 0,
    seq = 0;
  const dialog = id === "dialog",
    sheet = id === "sheet",
    menu = id === "menu",
    months = id === "months";
  const options = months
    ? ["Novembre", "Décembre", "Janvier"]
    : menu
      ? ["Modifier", "Archiver", "Supprimer"]
      : ["Courses", "Sorties", "Carburant"];
  if (months) selected = 1;
  function paint(focus = false) {
    ++seq;
    leaving = false;
    if (!open) {
      center(
        menu
          ? round("more_vert", "Plus d’actions")
          : dialog
            ? base("Archiver", "secondary")
            : sheet
              ? base("Reste à dépenser" + I("expand_less", 18), "secondary")
              : btn(options[selected] + I("expand_more", 18), "chip"),
      );
      if (seq > 1) c.soften(q("button"));
      q("button").onclick = () => {
        open = true;
        paint(!synthetic());
      };
    } else {
      if (dialog) {
        show(
          box(
            '<b>Archiver la ligne ?</b><div class="row spread">' +
              btn("Annuler") +
              btn("Archiver") +
              "</div>",
            "stack",
          ),
        );
        el.insertAdjacentHTML("beforeend", '<div class="scrim"></div>');
        fade(q(".scrim"));
        q(".scrim").onclick = () => leave();
      } else if (sheet) {
        show(
          box(
            '<div class="handle"></div><b>D’où vient ce chiffre ?</b><div class="row spread">Revenus attendus<b>2 580 €</b></div><div class="row spread">Déjà dépensé<b>294,70 €</b></div>' +
              btn("Fermer"),
            "stack sheetBody",
          ),
        );
        const body = q(".box");
        drag(
          c,
          body,
          "y",
          (d) => {
            if (leaving) return;
            body
              .getAnimations()
              .filter((a) => a.isSettle)
              .forEach((a) => a.cancel());
            body.style.translate = "0 " + Math.max(0, d) + "px";
          },
          (d) => {
            if (d > 50) leave();
            else c.settle(body, { translate: "0px 0" }, "medium");
          },
        );
      } else
        show(
          box(
            options
              .map((s, i) =>
                btn(
                  (menu
                    ? I(["edit", "archive", "delete"][i], 19)
                    : i === selected
                      ? I("check", 19)
                      : "") + s,
                  "menuRow " + (!menu && i === selected ? "selected" : ""),
                ),
              )
              .join(""),
          ),
        );
      const body = q(".box");
      // Opening a surface under a parked pointer isn't an intentional hover.
      if (!dialog && !sheet) {
        body.classList.add("awaitMove");
        body.onpointermove = (e) => {
          if (e.pointerType === "mouse" && (e.movementX || e.movementY)) {
            body.classList.remove("awaitMove");
            body.onpointermove = null;
          }
        };
      }
      motion(
        body,
        [
          {
            opacity: 0,
            transform: dialog
              ? "scale(" + T.dialog + ")"
              : sheet
                ? "translateY(100%)"
                : "translateY(-5px) scale(.97)",
          },
          { opacity: 1, transform: "none" },
        ],
        sheet ? "sheet" : "medium",
      );
      if (!sheet && !dialog) body.style.transformOrigin = "top right";
      $$("button", el).forEach((b, i) => {
        if (!sheet && !dialog) enter(b, 2, T.menu * i);
        b.onclick = () => leave(i);
      });
    }
    if (focus) handoff(el);
  }
  function leave(i) {
    if (!open || leaving) return;
    leaving = true;
    const token = ++seq,
      focus = !synthetic() && el.contains(document.activeElement);
    c.depart(
      q(".box"),
      sheet ? { translate: "0 120%" } : { transform: "scale(.98)" },
    );
    if (dialog) c.depart(q(".scrim"));
    after(curves.exit.ms, () => {
      if (token !== seq) return;
      if (i != null) selected = i;
      open = false;
      paint(focus);
    });
  }
  el.onkeydown = (e) => {
    if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      leave();
    }
  };
  paint();
  return script(
    "button",
    1200,
    () => click($$("button", el)[dialog ? 0 : months ? 2 : 1] || q("button")),
    850,
  );
}
// A single highlight lives behind the entire track. Capture the displayed
// rect before each change, including mid-flight reversals and font resizes.
function selectionTrack(c, strip, labels, icons) {
  const segmented = !icons;
  const { motion, script, click, el } = c;
  strip.innerHTML =
    '<i class="trackInk" aria-hidden="true"></i>' +
    labels
      .map((v, i) =>
        btn(
          (segmented ? tick : I(icons[i], 21)) +
            '<span class="navLabel">' +
            v +
            "</span>",
          segmented ? "part" : "tab",
          'aria-label="' + v + '"',
        ),
      )
      .join("");
  const buttons = $$("button", strip),
    indicator = $(".trackInk", strip);
  let index = 0;
  function place() {
    const tab = buttons[index],
      r = tab.getBoundingClientRect(),
      origin = strip.getBoundingClientRect();
    const zoom = origin.width / parseFloat(getComputedStyle(strip).width) || 1;
    Object.assign(indicator.style, {
      width: r.width / zoom + "px",
      height: r.height / zoom + "px",
      top: (r.top - origin.top) / zoom + "px",
      left: (r.left - origin.left) / zoom + "px",
    });
  }
  function select(next, animate = true) {
    if (animate && next === index) return;
    const start = indicator.getBoundingClientRect();
    const glyphs = buttons.map((b) => $(segmented ? ".navLabel" : ".sym", b));
    const old = glyphs.map((n) => n.getBoundingClientRect().left);
    indicator.getAnimations().forEach((a) => a.cancel());
    strip.classList.remove("moving");
    index = next;
    buttons.forEach((b, j) => {
      const chosen = j === next;
      b.classList.toggle("current", chosen);
      b.setAttribute("aria-pressed", chosen);
      if (!segmented) $(".navLabel", b).hidden = !chosen;
      $$("span,svg,path", b).forEach((n) =>
        n.getAnimations().forEach((a) => a.cancel()),
      );
    });
    place();
    if (!animate || reduced) return;
    const end = indicator.getBoundingClientRect(),
      zoom = end.width / parseFloat(indicator.style.width) || 1,
      dx = (start.x - end.x) / zoom;
    const startTransform =
      "translateX(" + dx + "px) scaleX(" + start.width / end.width + ")";
    strip.classList.add("moving");
    const flight = motion(
      indicator,
      [{ transform: startTransform }, { transform: "none" }],
      segmented ? "medium" : "standard",
    );
    flight.onfinish = () => strip.classList.remove("moving");
    if (segmented) {
      // A brief stretch of the fill, then a handwritten check. No label squashing.
      motion(
        indicator,
        [
          { scale: "1 1" },
          { scale: "1.06 .91", offset: 0.27 },
          { scale: ".975 1.035", offset: 0.64 },
          { scale: "1 1" },
        ],
        "spin",
        0,
        320,
      );
      const mark = $("svg", buttons[index]);
      motion(
        mark,
        [
          { opacity: 0, transform: "scale(.55) rotate(-18deg)" },
          { opacity: 1, transform: "none" },
        ],
        "fast",
        70,
      );
      motion(
        $("path", mark),
        [
          { strokeDasharray: "1", strokeDashoffset: 1 },
          { strokeDasharray: "1", strokeDashoffset: 0 },
        ],
        "fade",
        88,
      );
    } else {
      const text = $(".navLabel", buttons[index]);
      motion(
        text,
        [
          { opacity: 0, translate: "-4px 0" },
          { opacity: 1, translate: "0px 0" },
        ],
        "fx",
        72,
      );
      motion(
        glyphs[index],
        [
          { fontVariationSettings: '"FILL" 0' },
          { fontVariationSettings: '"FILL" 1' },
        ],
        "fade",
      );
    }
    glyphs.forEach((n, j) => {
      const offset = (old[j] - n.getBoundingClientRect().left) / zoom;
      if (Math.abs(offset) > 0.25)
        motion(
          n,
          [{ translate: offset + "px 0" }, { translate: "0px 0" }],
          "standard",
        );
    });
  }
  buttons.forEach((b, i) => {
    b.onclick = () => select(i);
    b.onkeydown = (e) => {
      if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      const next =
        (i + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) %
        buttons.length;
      buttons[next].focus({ preventScroll: true });
      select(next);
    };
  });
  select(0, false);
  const resize = new ResizeObserver(place);
  resize.observe(strip);
  c.cleanup(() => resize.disconnect());
  return segmented
    ? script(
        () => click(buttons[1]),
        900,
        () => click(buttons[0]),
        880,
      )
    : script(
        () => select(1),
        650,
        () => select(2),
        650,
        () => select(3),
        800,
      );
}

function accountPager(c) {
  const { show, q, all, el, motion, script } = c;
  const accounts = [
    ["Compte courant", 148235],
    ["Espèces", 4000],
    ["Carte titres-restaurant", 14350],
  ];
  show(
    '<div class="hero pagerPage"><div class="accountTrack">' +
      accounts
        .map(
          ([name, amount]) =>
            '<div class="accountSlide"><b>' +
            name +
            '</b><small>Solde</small><span class="digits">' +
            money(amount) +
            "</span></div>",
        )
        .join("") +
      '</div></div><div class="row pagerControls">' +
      round("chevron_left", "Précédent") +
      '<div class="pagerDots">' +
      accounts
        .map(([n], i) =>
          btn(
            "<i></i>",
            "pageDot",
            'aria-label="' + n + ", " + (i + 1) + ' sur 3"',
          ),
        )
        .join("") +
      '<i class="positionInk"></i></div>' +
      round("chevron_right", "Suivant") +
      "</div>",
    "stack",
  );
  const page = q(".pagerPage"),
    track = q(".accountTrack"),
    dots = all(".pageDot"),
    slides = all(".accountSlide"),
    marker = q(".positionInk"),
    [prev, next] = all(".round");
  let index = 0,
    dragFrom = null;
  function position(n, transform, animate) {
    const from = getComputedStyle(n).transform;
    n.getAnimations().forEach((a) => a.cancel());
    n.style.transform = transform;
    if (animate && !reduced)
      motion(n, [{ transform: from }, { transform }], "medium");
  }
  function move(value, animate) {
    position(track, "translateX(" + -100 * value + "%)", animate);
    position(marker, "translateX(" + 32 * value + "px)", animate);
  }
  function select(target, animate = true) {
    const bounded = Math.min(accounts.length - 1, Math.max(0, target));
    if (animate && bounded === index && dragFrom === null) return;
    const changed = index !== bounded;
    index = bounded;
    dragFrom = null;
    move(index, animate);
    dots.forEach((b, i) => {
      b.setAttribute("aria-pressed", i === index);
      slides[i].setAttribute("aria-hidden", i !== index);
    });
    prev.disabled = !index;
    next.disabled = index === accounts.length - 1;
    if (changed && animate) {
      if (reduced) c.fade(slides[index]);
      else {
        const amount = $(".digits", slides[index]);
        motion(
          amount,
          [
            { opacity: 0.55, translate: "0 4px" },
            { opacity: 1, translate: "0 0" },
          ],
          "standard",
          70,
        );
        motion(
          marker,
          [{ scale: "1 1" }, { scale: "1.42 .9" }, { scale: "1 1" }],
          "spin",
          0,
          305,
        );
      }
    }
  }
  select(0, false);
  dots.forEach((b, i) => (b.onclick = () => select(i)));
  prev.onclick = () => select(index - 1);
  next.onclick = () => select(index + 1);
  el.onkeydown = (e) => {
    if (!["ArrowRight", "ArrowLeft"].includes(e.key)) return;
    e.preventDefault();
    select(index + (e.key === "ArrowRight" ? 1 : -1));
    dots[index].focus({ preventScroll: true });
  };
  drag(
    c,
    page,
    "x",
    (d) => {
      const width = page.getBoundingClientRect().width;
      if (dragFrom === null)
        dragFrom =
          -new DOMMatrix(getComputedStyle(track).transform).m41 / width;
      const value = dragFrom - d / width;
      const max = accounts.length - 1;
      move(
        value < 0
          ? value * 0.14
          : value > max
            ? max + (value - max) * 0.14
            : value,
        false,
      );
    },
    (d) => select(index + (Math.abs(d) >= 40 ? Math.sign(-d) : 0)),
  );
  return script(
    () => select(1),
    1000,
    () => select(2),
    1000,
    () => select(0),
    850,
  );
}

function pocketPages(c) {
  const { show, q, all, el, motion, script } = c;
  const row = (icon, name, now, then) =>
    '<div class="pocketRow">' +
    I(icon, 18) +
    "<b>" +
    name +
    '</b><span class="num">' +
    now +
    "<small>" +
    then +
    "</small></span></div>";
  show(
    '<div class="hero pocketCard"><div class="pocketTrack"><div class="pocketPage"><small>Reste à dépenser</small><b class="pocketStroke num">507,85 €</b><div class="pocketPace"><span class="num">19,53 €<small>par jour</small></span><span class="num">78,13 €<small>jusqu’à dimanche</small></span></div></div><div class="pocketPage"><small>Comptes</small>' +
      row("account_balance", "Compte courant", "1 482,35 €", "706,10 €") +
      row("payments", "Espèces", "40,00 €", "40,00 €") +
      '</div></div></div><div class="row pagerControls"><div class="pagerDots">' +
      ["Reste à dépenser", "Comptes"]
        .map((n, i) =>
          btn(
            "<i></i>",
            "pageDot",
            'aria-label="' + n + ", page " + (i + 1) + ' sur 2"',
          ),
        )
        .join("") +
      '<i class="positionInk"></i></div></div>',
    "stack",
  );
  const card = q(".pocketCard"),
    track = q(".pocketTrack"),
    marker = q(".positionInk"),
    dots = all(".pageDot"),
    pages = all(".pocketPage");
  let index = 0,
    from = null;
  function place(n, transform, animate) {
    const start = getComputedStyle(n).transform;
    n.getAnimations().forEach((a) => a.cancel());
    n.style.transform = transform;
    if (animate && !reduced)
      motion(n, [{ transform: start }, { transform }], "medium");
  }
  function move(value, animate) {
    place(track, "translateX(" + -100 * value + "%)", animate);
    place(marker, "translateX(" + 32 * value + "px)", animate);
  }
  function select(target, animate = true) {
    index = Math.min(1, Math.max(0, target));
    from = null;
    move(index, animate);
    dots.forEach((b, i) => {
      b.setAttribute("aria-pressed", i === index);
      pages[i].setAttribute("aria-hidden", i !== index);
    });
  }
  select(0, false);
  dots.forEach((b, i) => (b.onclick = () => select(i)));
  el.onkeydown = (e) => {
    if (!["ArrowRight", "ArrowLeft"].includes(e.key)) return;
    e.preventDefault();
    select(index + (e.key === "ArrowRight" ? 1 : -1));
    dots[index].focus({ preventScroll: true });
  };
  drag(
    c,
    card,
    "x",
    (d) => {
      const width = card.getBoundingClientRect().width;
      if (from === null)
        from = -new DOMMatrix(getComputedStyle(track).transform).m41 / width;
      const value = from - d / width;
      move(
        value < 0 ? value * 0.14 : value > 1 ? 1 + (value - 1) * 0.14 : value,
        false,
      );
    },
    (d) => select(index + (Math.abs(d) >= 40 ? Math.sign(-d) : 0)),
  );
  return script(
    () => select(1),
    1400,
    () => select(0),
    900,
  );
}

function secondAction(c) {
  const { show, q, on, settle, script } = c;
  // The preview's icon font is a subset: stand-ins for the app's glyphs.
  const offer = (glyph, label) =>
    btn(
      I(glyph, 19) + "<span>" + label + "</span>",
      "altAction",
      'tabindex="-1"',
    );
  show(
    '<div class="addAlt"><div class="altStack">' +
      offer("account_balance_wallet", "Revenu") +
      offer("sync", "Virement") +
      offer("shopping_cart", "Tester un achat") +
      "</div>" +
      fab() +
      "</div>",
    "center",
  );
  const wrap = q(".addAlt"),
    add = q(".fab"),
    alt = q(".altStack"),
    offers = [...alt.children],
    nearest = offers[offers.length - 1],
    rim = q(".rim");
  let open = false,
    held = false,
    clock;
  alt.inert = true;
  function set(next) {
    clock?.cancel();
    if (open === next) return;
    open = next;
    alt.inert = !open;
    settle(
      alt,
      {
        opacity: open ? "1" : "0",
        transform: open ? "translateY(0px)" : "translateY(16px)",
      },
      open ? "fast" : "exit",
    );
    settle(rim, { translate: open ? "0px -4px" : "0px 0px" }, "fast");
  }
  function later(ms, next) {
    clock?.cancel();
    clock = wrap.animate([], ms);
    clock.onfinish = () => {
      if (next) held = true;
      set(next);
    };
  }
  c.cleanup(() => clock?.cancel());
  const over = (e) =>
    offers.find((button) => {
      const r = button.getBoundingClientRect();
      return (
        open &&
        e.clientX >= r.left &&
        e.clientX <= r.right &&
        e.clientY >= r.top &&
        e.clientY <= r.bottom
      );
    });
  const heat = (hot) => {
    for (const button of offers) button.classList.toggle("hot", button === hot);
  };
  on(add, "pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    held = false;
    later(380, true);
  });
  on(wrap, "pointermove", (e) => heat(over(e)));
  on(wrap, "pointerup", (e) => {
    if (held && over(e)) set(false);
    else if (!held) clock?.cancel();
  });
  on(wrap, "pointerenter", (e) => {
    if (e.pointerType === "mouse") later(140, true);
  });
  on(wrap, "pointerleave", (e) => {
    if (e.pointerType === "mouse") later(260, false);
  });
  on(add, "keydown", (e) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      set(true);
      nearest.focus({ preventScroll: true });
    }
  });
  on(wrap, "keydown", (e) => {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      set(false);
      add.focus({ preventScroll: true });
    }
  });
  for (const button of offers) button.onclick = () => set(false);
  add.onclick = (e) => {
    if (held) e.preventDefault();
    held = false;
  };
  return script(
    380,
    () => set(true),
    1300,
    () => heat(offers[1]),
    450,
    () => {
      heat();
      set(false);
    },
    600,
  );
}

function slipStack(c) {
  const { show, q, all, motion, depart, fade, after, script } = c;
  const start = [
    ["Électricité", "68 € aujourd’hui", "Valider"],
    ["Reprendre 180 €", "de la poche Voyage", "C’est fait"],
    ["Point de la semaine", "3 dépenses à ranger", "Commencer"],
  ];
  let slips = [...start],
    busy = false;
  const slipBody = ([title, sub, action], front) =>
    '<span class="slipText"><b>' +
    title +
    "</b>" +
    (front ? "<small>" + sub + "</small>" : "") +
    "</span>" +
    (front ? btn(action, "slipDo") : "");
  function draw() {
    show(
      '<div class="mouth">' +
        slips
          .map((s, i) =>
            i
              ? btn(
                  slipBody(s, false),
                  "slip behind",
                  'style="--i:' + i + '" aria-label="' + s[0] + '"',
                )
              : '<div class="slip front">' + slipBody(s, true) + "</div>",
          )
          .reverse()
          .join("") +
        (slips.length ? "" : btn("Recommencer", "text slipAgain")) +
        '</div><div class="hero mouthPocket"><small>Reste à dépenser</small><b class="pocketStroke num">507,85 €</b></div>',
      "stack",
    );
    q(".mouth").style.setProperty("--n", Math.max(0, slips.length - 1));
    busy = false;
    if (q(".slipDo")) q(".slipDo").onclick = putAway;
    if (q(".slipAgain"))
      q(".slipAgain").onclick = () => {
        slips = [...start];
        draw();
        fade(q(".mouth"));
      };
    all(".behind").forEach((b) => {
      b.onclick = () => bring(slips.findIndex((s) => s[0] === b.ariaLabel));
    });
  }
  function rise(y) {
    const front = q(".slip.front");
    if (front)
      motion(
        front,
        [
          { transform: "translateY(" + y + "px)" },
          { transform: "translateY(0)" },
        ],
        "fast",
      );
  }
  function putAway() {
    if (busy || !slips.length) return;
    busy = true;
    const front = q(".slip.front");
    const done = () => {
      slips = slips.slice(1);
      draw();
      rise(-6);
    };
    if (reduced) return done();
    const leave = depart(front, { transform: "translateY(86px)" }, 300);
    leave?.effect.setKeyframes([
      { transform: "translateY(0)", opacity: 1 },
      { transform: "translateY(86px)", opacity: 1 },
    ]);
    after(290, done);
  }
  function bring(i) {
    if (busy || i < 1) return;
    slips = [slips[i], ...slips.filter((_, j) => j !== i)];
    draw();
    rise(-18);
  }
  draw();
  return script(putAway, 1100, () => bring(1), 1000, putAway, 1000);
}

// The pocket closes (D14): the stroke of + is drawn across its top, from the
// left, once the last slip has dropped in.
function pocketClose(c) {
  const { show, q, motion, fade, script } = c;
  let shut = false;
  function draw() {
    show(
      '<div class="hero mouthPocket closingPocket">' +
        (shut ? '<i class="closeStroke" aria-hidden="true"></i>' : "") +
        "<small>Reste de novembre</small>" +
        '<b class="num">126,40 €</b><small>' +
        (shut ? "Mis dans ta poche Voyage" : "sur 582,35 € de marge prévue") +
        "</small></div>" +
        base(shut ? "Rouvrir novembre" : "Clôturer novembre"),
      "stack",
    );
    q("button").onclick = toggle;
  }
  function toggle() {
    shut = !shut;
    draw();
    if (!shut) return fade(q(".mouthPocket"));
    if (reduced) return;
    motion(
      q(".closeStroke"),
      [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
      "standard",
      250,
      300,
      true,
    )?.effect.updateTiming({ fill: "backwards" });
  }
  draw();
  return script(toggle, 1600, toggle, 900);
}

function objectPress(c) {
  const { show, q, all, settle, script } = c;
  show(
    btn(
      "507,85 €",
      "pocketStroke num",
      'aria-label="Reste à dépenser, 507,85 €"',
    ) +
      '<div class="row objectRow">' +
      btn(
        '<small>mar. 15</small><b>Netflix</b><span class="num">13,49 €</span>',
        "ticket",
      ) +
      btn(
        '<span class="potShape">' +
          I("beach_access", 22) +
          '</span><b>Voyage</b><span class="num">1 800 €</span>',
        "filled",
      ) +
      "</div>",
    "stack objectDemo",
  );
  const parts = [
    [q(".pocketStroke"), q(".pocketStroke"), "-5px 0px", null],
    [q(".ticket"), q(".ticket"), "0px 0px", "0px -3px"],
    [q(".filled"), q(".potShape"), "0px 0px", "0px -3px"],
  ];
  const set = (n, translate) => {
    if (!reduced) settle(n, { translate }, "fast");
  };
  for (const [b, n, press, hover] of parts) {
    const pressed = (on) => b.classList.toggle("pressed", on);
    b.onpointerenter = (e) => {
      if (hover && e.pointerType === "mouse") set(n, hover);
    };
    b.onpointerdown = () => {
      pressed(true);
      set(n, press);
    };
    b.onpointerup = (e) => {
      pressed(false);
      set(n, hover && e.pointerType === "mouse" ? hover : "0px 0px");
    };
    b.onpointerleave = b.onpointercancel = () => {
      pressed(false);
      set(n, "0px 0px");
    };
  }
  const tap = (i) => () => {
    const [b, n, press, hover] = parts[i];
    if (hover) set(n, hover);
    c.after(hover ? 260 : 0, () => {
      b.classList.add("pressed");
      set(n, press);
    });
    c.after(hover ? 420 : 150, () => {
      b.classList.remove("pressed");
      set(n, "0px 0px");
    });
  };
  all("button").forEach((b) => b.classList.remove("pressed"));
  return script(tap(0), 800, tap(1), 900, tap(2), 900);
}

function spendingLine(c) {
  const { show, all, settle, fade, script } = c;
  const lines = [
    ["shopping_cart", "Courses", 37, "green", "Il reste 13 € jusqu’à dimanche"],
    ["redeem", "Cadeaux", 70, "purple", "Il reste 105 € sur 150 €"],
    ["directions_car", "Carburant", 38, "blue", "Il reste 30 € sur 80 €"],
  ];
  show(
    lines
      .map(
        ([icon, name, fill, color, text], i) =>
          '<div class="spend">' +
          btn(
            '<i class="' +
              color +
              '" style="width:' +
              fill +
              '%"></i><span>' +
              I(icon, 20) +
              "<b>" +
              name +
              "</b></span>",
            "spendBar",
            'aria-expanded="false" aria-controls="spend-' + i + '"',
          ) +
          '<div class="spendMore" id="spend-' +
          i +
          '"><div><b>' +
          text +
          '</b><small>D’habitude 75 € par mois</small><div class="miniMonths"><i style="height:55%"></i><i style="height:80%"></i><i style="height:38%"></i><i style="height:64%"></i><i style="height:48%"></i></div></div></div></div>',
      )
      .join(""),
    "stack spendDemo",
  );
  const bars = all(".spendBar"),
    more = all(".spendMore");
  let open = -1;
  function toggle(i) {
    open = open === i ? -1 : i;
    bars.forEach((b, j) => {
      const on = j === open,
        was = b.ariaExpanded === "true";
      b.ariaExpanded = String(on);
      more[j].inert = !on;
      if (on === was) return;
      const height = more[j].firstElementChild.offsetHeight;
      settle(more[j], { height: on ? height + "px" : "0px" });
      if (on) fade(more[j].firstElementChild);
    });
  }
  more.forEach((m) => (m.inert = true));
  bars.forEach((b, i) => (b.onclick = () => toggle(i)));
  return script(
    () => toggle(0),
    1200,
    () => toggle(1),
    1200,
    () => toggle(1),
    800,
  );
}

function compactHeader(c, quiet = false) {
  const { show, q, on, motion, script } = c;
  show(
    box(
      '<div class="compactHead' +
        (quiet ? " quietHead" : "") +
        '"><b>Accueil</b><small>5 déc. – 4 janv.</small></div><div class="stack">' +
        ["Courses", "Sorties", "Cadeaux", "Carburant", "Coiffeur", "Animaux"]
          .map((v, i) =>
            line(
              [
                "shopping_cart",
                "restaurant",
                "redeem",
                "directions_car",
                "content_cut",
                "pets",
              ][i],
              v,
              ["64,30 €", "80 €", "45 €", "50 €", "0 €", "12,90 €"][i],
            ),
          )
          .join("") +
        "</div>",
      "scrollBox",
    ),
  );
  const list = q(".scrollBox"),
    head = q(".compactHead");
  list.tabIndex = 0;
  list.setAttribute("aria-label", "Dépenses");
  list.setAttribute("role", "region");
  const refresh = () => {
    const progress = reduced
      ? Number(list.scrollTop > 24)
      : Math.max(0, Math.min(1, list.scrollTop / 46));
    head.style.setProperty("--fold", progress);
  };
  on(list, "scroll", refresh, { passive: true });
  let timer,
    manual = false;
  const stop = () => {
    manual = true;
    timer?.cancel();
  };
  for (const name of ["wheel", "pointerdown", "keydown"])
    on(list, name, stop, { passive: true });
  function scrollTo(y) {
    if (manual) return;
    if (reduced) {
      list.scrollTop = y;
      refresh();
      return;
    }
    const from = list.scrollTop;
    timer = motion(list, [{}, {}], "spin", 0, 600);
    const frame = () => {
      if (!c.valid() || manual || timer.playState === "idle") return;
      const t = Math.min(1, (timer.currentTime || 0) / 600);
      list.scrollTop = from + (y - from) * (0.5 - 0.5 * Math.cos(Math.PI * t));
      refresh();
      if (t < 1) requestAnimationFrame(frame);
    };
    frame();
  }
  return script(
    () => scrollTo(92),
    1220,
    () => scrollTo(0),
    1000,
  );
}

function navigation(c) {
  const {
    show,
    el,
    q,
    all,
    motion,
    script,
    spec: { id },
  } = c;
  let index = 0,
    collapsed = false;
  const names = ["Accueil", "Activité", "Plan", "Comptes"],
    icons = ["home", "receipt_long", "edit_note", "account_balance_wallet"];
  if (id === "pager") return accountPager(c);
  if (id === "dock") {
    show('<div class="dock navItems"></div>');
    return selectionTrack(c, q(".dock"), names, icons);
  }
  if (id === "rail") {
    show(
      box(
        round("left_panel_close", "Masquer la barre latérale") +
          '<div class="stack navItems railItems"></div>',
        "stack",
      ),
    );
    const strip = q(".navItems"),
      rail = q(".box");
    rail.classList.add("foldingRail");
    strip.innerHTML = names
      .slice(0, 3)
      .map((v, i) =>
        btn(
          I(icons[i], 21) + '<span class="navLabel">' + v + "</span>",
          "menuRow",
          'aria-label="' + v + '"',
        ),
      )
      .join("");
    function layout(i) {
      index = i;
      all(".navItems button").forEach((b, j) => {
        b.classList.toggle("current", j === i);
        b.setAttribute("aria-pressed", j === i);
        const text = $(".navLabel", b);
        c.settle(
          text,
          { opacity: collapsed ? "0" : "1" },
          "fx",
          collapsed ? 0 : 85,
        );
        b.onclick = () => layout(j);
      });
    }
    layout(0);
    q(".round").onclick = () => {
      collapsed = !collapsed;
      const b = q(".round");
      b.innerHTML = I(collapsed ? "left_panel_open" : "left_panel_close");
      b.setAttribute(
        "aria-label",
        collapsed ? "Afficher la barre latérale" : "Masquer la barre latérale",
      );
      layout(index);
      c.settle(rail, { width: collapsed ? "72px" : "100%" });
    };
    return script(".round", 900, ".round", 850);
  }
  if (id === "month" || id === "now") {
    const away = id === "now",
      month = ["Novembre", "Décembre", "Janvier", "Février"];
    index = away ? 2 : 1;
    show(
      '<div class="row spread box">' +
        round("chevron_left", "Mois précédent") +
        '<b class="monthName"></b>' +
        round("chevron_right", "Mois suivant") +
        "</div>" +
        (away
          ? btn(
              I("today", 17) + "Revenir à décembre",
              "chip",
              'style="justify-self:center"',
            )
          : " "),
      "stack",
    );
    const n = q(".monthName"),
      [prev, next] = all(".round");
    function change(nextIndex, animate = true) {
      if (animate && (nextIndex < 0 || nextIndex > 3 || nextIndex === index))
        return;
      const dir = nextIndex > index ? 1 : -1;
      index = Math.max(0, Math.min(3, nextIndex));
      n.textContent = month[index];
      n.classList.toggle("underlined", index === 1);
      prev.disabled = index === 0;
      next.disabled = index === 3;
      if (animate) {
        const prev = getComputedStyle(n),
          from = n.getAnimations().length
            ? prev.translate
            : dir * T.axis + "px 0";
        n.getAnimations().forEach((a) => a.cancel());
        motion(
          n,
          [
            { opacity: 0.42, translate: from },
            { opacity: 1, translate: "0 0" },
          ],
          "medium",
        );
      }
      if (away) {
        const chip = q(".chip");
        chip.inert = index === 1;
        if (animate)
          c.settle(
            chip,
            {
              opacity: index === 1 ? "0" : "1",
              translate: index === 1 ? "0 8px" : "0px 0",
            },
            index === 1 ? "exit" : "standard",
          );
      }
    }
    prev.onclick = () => change(index - 1);
    next.onclick = () => change(index + 1);
    if (away) q(".chip").onclick = () => change(1);
    drag(
      c,
      n,
      "x",
      () => {},
      (d) => {
        if (Math.abs(d) >= 40) change(index + (d < 0 ? 1 : -1));
      },
    );
    change(index, false);
    return away
      ? script(".chip", 800, () => change(2), 900)
      : script(
          () => change(2),
          900,
          () => change(1),
          900,
        );
  }
  if (id === "header") return compactHeader(c);
  const back = id === "back";
  show(
    '<div class="stack">' +
      box(line("account_balance", "Compte courant", "1 482,35 €")) +
      btn("Voir le détail" + I("chevron_right"), "chip") +
      '</div><div class="box detail"><b>Compte courant</b><p class="digits">1 482,35 €</p>' +
      btn(I("arrow_back") + "Retour") +
      "</div>",
    "detailStack",
  );
  const panel = q(".detail");
  panel.hidden = !back;
  const list = q(".stack");
  let leaving = false;
  const toggle = (open) => {
    if (leaving) return;
    list.inert = open;
    if (open) {
      panel.hidden = false;
      panel.style.transform = "none";
      panel.style.borderRadius = "";
      motion(
        panel,
        [
          { opacity: 0, translate: platform === "w" ? "0 0" : "28px 0" },
          { opacity: 1, translate: "0 0" },
        ],
        "fade",
      );
    } else {
      leaving = true;
      const flight = c.depart(
        panel,
        back
          ? { transform: "translateX(110%) scale(.94)" }
          : { translate: platform === "w" ? "0px 0" : "18px 0" },
      );
      flight.onfinish = () => {
        panel.hidden = true;
        leaving = false;
        flight.cancel();
      };
    }
    if (!c.synthetic()) handoff(open ? panel : list);
  };
  q(".chip").onclick = () => toggle(true);
  q(".detail button").onclick = () => toggle(false);
  list.inert = back;
  const move = (d) => {
    if (leaving) return;
    panel
      .getAnimations()
      .filter((a) => a.isSettle)
      .forEach((a) => a.cancel());
    const distance = Math.max(0, d),
      p = reduced ? 0 : Math.min(1, distance / panel.offsetWidth);
    panel.style.transform =
      "translateX(" + distance + "px) scale(" + (1 - 0.1 * p) + ")";
    panel.style.borderRadius = 16 + 18 * p + "px";
  };
  if (back)
    drag(c, panel, "x", move, (d) => {
      if (d > panel.offsetWidth * 0.32) toggle(false);
      else
        c.settle(panel, { transform: "none", borderRadius: "16px" }, "medium");
    });
  return back
    ? script(
        () =>
          c.settle(
            panel,
            { transform: "translateX(55%) scale(.945)", borderRadius: "26px" },
            "medium",
          ),
        330,
        ".detail button",
        820,
        ".chip",
        750,
      )
    : script(".chip", 900, ".detail button", 800);
}
function lists(c) {
  const {
    el,
    q,
    all,
    enter,
    motion,
    show,
    script,
    spec: { id },
  } = c;
  let on = false,
    seq = 0;
  const rows = [
    food(),
    line("bakery_dining", "Boulangerie", "3,50 €", "orange"),
    line("train", "Transport", "12 €"),
  ];
  if (id === "expand") {
    show(
      box(
        btn(
          "<b>Alimentation</b>" + I("expand_more"),
          "menuRow spread",
          'aria-expanded="false"',
        ) +
          '<div hidden class="items stack">' +
          rows.slice(0, 2).join("") +
          "</div>",
      ),
    );
    const panel = q(".items"),
      arrow = q(".sym");
    el.classList.add("disclosureDemo");
    panel.style.cssText =
      "height:0;overflow:hidden;opacity:0;align-content:start";
    q("button").onclick = () => {
      on = !on;
      panel.hidden = false;
      panel.inert = !on;
      q("button").setAttribute("aria-expanded", on);
      c.settle(
        panel,
        {
          height: on ? panel.scrollHeight + "px" : "0px",
          opacity: on ? "1" : "0",
        },
        on ? "standard" : "exit",
      );
      c.settle(arrow, { rotate: on ? "180deg" : "0deg" }, "fast");
    };
    return script("button", 950, "button", 850);
  }
  if (id === "reorder") {
    show(
      box(
        ["Maison", "Loisirs", "Transport"]
          .map((v, i) =>
            btn(
              I(["cottage", "movie", "train"][i]) +
                '<span style="flex:1">' +
                v +
                "</span>" +
                I(i ? "expand_less" : "expand_more"),
              "menuRow",
              'aria-label="' + (i ? "Monter " : "Descendre ") + v + '"',
            ),
          )
          .join(""),
      ),
    );
    function update() {
      const items = all("button");
      items.forEach((b, i) => {
        b.lastElementChild.textContent = i ? "expand_less" : "expand_more";
        b.setAttribute(
          "aria-label",
          (i ? "Monter " : "Descendre ") + $("span:not(.sym)", b).textContent,
        );
        b.onclick = () => {
          const other = items[i ? i - 1 : 1],
            pair = [b, other];
          const from = pair.map((n) => n.getBoundingClientRect().top);
          pair.forEach((n) =>
            n
              .getAnimations()
              .filter((a) => a.isReorder)
              .forEach((a) => a.cancel()),
          );
          if (!i) b.before(other);
          else other.before(b);
          pair.forEach((n, j) => {
            const dy = from[j] - n.getBoundingClientRect().top;
            if (!reduced)
              motion(
                n,
                [{ translate: "0 " + dy + "px" }, { translate: "0 0" }],
                "medium",
              ).isReorder = true;
          });
          update();
          if (!c.synthetic()) b.focus({ preventScroll: true });
        };
      });
    }
    update();
    return script("button", 950, "button", 900);
  }
  if (id === "highlight") {
    show(box(rows.map((r) => btn(r, "menuRow")).join("")));
    all("button").forEach(
      (b) =>
        (b.onclick = () => {
          const tone = getComputedStyle(b).backgroundColor;
          motion(
            b,
            [
              { backgroundColor: tone },
              { backgroundColor: "var(--soft)", offset: 0.09 },
              { backgroundColor: "var(--soft)", offset: 0.76 },
              { backgroundColor: tone },
            ],
            "spin",
            0,
            1200,
            true,
          );
        }),
    );
    return script("button:nth-child(2)", 1500);
  }
  if (id === "empty") {
    show(
      box(
        '<div class="mid">' +
          I("account_balance_wallet", 36) +
          "<p>Pas encore de poche</p></div>" +
          base("Créer une poche"),
        "stack",
      ),
    );
    q("button").onclick = () =>
      all(".box>*").forEach((n, i) =>
        motion(
          n,
          [
            { translate: "0 6px", opacity: 0.68 },
            { translate: "0 0", opacity: 1 },
          ],
          "standard",
          Math.min(i, T.cap - 1) * T.list,
        ),
      );
    return script("button", 950);
  }
  if (id === "banner") {
    function paint() {
      show(
        on
          ? btn("Afficher le rappel", "chip")
          : box(
              '<div class="row spread"><b>Novembre est terminé</b>' +
                round("close", "Fermer") +
                '</div><p class="accent">Clôturer</p>',
            ),
        "stack",
      );
      q("button").onclick = () => {
        if (seq) return;
        seq = 1;
        const old = el.firstElementChild;
        old.style.transformOrigin = "center top";
        c.depart(old, on ? {} : { transform: "scaleY(.9)" }).onfinish = () => {
          on = !on;
          seq = 0;
          paint();
          enter(el.firstElementChild, on ? 4 : -6);
        };
      };
    }
    paint();
    return script("button", 750, "button", 900);
  }
  const loading = id === "skeleton",
    arrival = id === "arrival",
    auto = id === "auto";
  const filter = id === "filter",
    removed = id === "remove",
    adding = id === "insert";
  const label = loading
    ? "Actualiser"
    : arrival
      ? "Ouvrir"
      : auto
        ? "Simuler une écriture"
        : filter
          ? "Courses"
          : removed
            ? "Supprimer"
            : "Ajouter";
  const first = auto ? line("bolt", "Prêt auto", "216 €") : rows[0];
  const initial = adding || auto ? 0 : 1;
  const entry = (r, visible = true) =>
    '<div class="entry" style="height:' +
    (visible ? 46 : 0) +
    "px;opacity:" +
    (visible ? 1 : 0) +
    '" aria-hidden="' +
    !visible +
    '">' +
    r +
    "</div>";
  show(
    box(
      '<div class="entries">' +
        entry(first, !!initial) +
        rows
          .slice(1)
          .map((r) => entry(r))
          .join("") +
        "</div>" +
        (loading
          ? '<div class="placeholder" aria-hidden="true">' +
            [86, 62, 75]
              .map(
                (w) => '<div class="skeleton" style="width:' + w + '%"></div>',
              )
              .join("") +
            "</div>"
          : ""),
    ) +
      '<div class="actionSlot">' +
      btn(label, "chip") +
      (removed || adding
        ? snack(removed ? "Opération supprimée" : "Dépense enregistrée")
        : "") +
      "</div>",
    "listDemo",
  );
  const button = q(".chip"),
    entries = all(".entry"),
    message = q(".snackbar"),
    body = q(".entries");
  if (message) message.hidden = true;
  const stage = (node, visible) => {
    node.setAttribute("aria-hidden", !visible);
    c.settle(
      node,
      { height: visible ? "46px" : "0px", opacity: visible ? "1" : "0" },
      visible ? "standard" : "exit",
    );
  };
  function edit() {
    const focus = el.contains(document.activeElement);
    on = !on;
    if (filter) {
      button.textContent = on ? "Tout" : "Courses";
      entries.slice(1).forEach((n) => stage(n, !on));
      return;
    }
    const visible = removed ? !on : on;
    stage(entries[0], visible);
    if (auto) {
      if (on)
        motion(
          entries[0].firstElementChild,
          [
            { backgroundColor: "var(--band)", color: "#211b00" },
            { backgroundColor: "var(--band)", color: "#211b00", offset: 0.89 },
            { backgroundColor: "transparent", color: "var(--ink)" },
          ],
          "spin",
          0,
          2234,
          true,
        );
      return;
    }
    message.hidden = !on;
    button.hidden = on;
    if (on) enter(message, 16);
    else c.soften(button);
    if (focus && !c.synthetic())
      (on ? q(".snackbar button") : button).focus({ preventScroll: true });
  }
  if (message) q(".snackbar button").onclick = edit;
  button.onclick =
    loading || arrival
      ? async () => {
          if (button.hasAttribute("aria-busy")) return;
          button.setAttribute("aria-busy", "true");
          if (loading) {
            c.settle(body, { opacity: "0" }, "fade");
            c.settle(q(".placeholder"), { opacity: "1" }, "fade");
            if (!(await c.wait(980))) return;
            c.settle(q(".placeholder"), { opacity: "0" }, "exit");
            body.style.opacity = "1";
          }
          entries.forEach((n, i) =>
            enter(n, T.arrive, Math.min(i, T.cap - 1) * T.list),
          );
          if (await c.wait(340)) button.removeAttribute("aria-busy");
        }
      : edit;
  return loading || arrival || auto
    ? script(".chip", auto ? 2600 : loading ? 1800 : 1050)
    : script(".chip", 1100, filter ? ".chip" : ".snackbar button", 800);
}
function finance(c) {
  const {
    show,
    q,
    all,
    enter,
    motion,
    ink,
    script,
    click,
    spec: { id },
  } = c;
  let state = false,
    idx = 0;
  if (id === "balance") {
    show(
      hero() + btn("− 4,20 €", "chip", 'style="justify-self:center"'),
      "stack",
    );
    q("button").onclick = () => {
      state = !state;
      drawDigits(
        c,
        q(".amountText"),
        state ? 78565 : 78145,
        state ? 78145 : 78565,
      );
      q("button").textContent = state ? "Annuler" : "− 4,20 €";
    };
    return script("button", 1500, "button", 1100);
  }
  if (id === "ink") {
    show(
      box(
        '<div class="row">' +
          avatar("flight") +
          '<div style="flex:1">Voyage</div><b class="pencil">180 €</b></div>' +
          base("C’est fait"),
        "stack",
      ),
    );
    q(".avatar").style.border = "1.5px dashed var(--pencil)";
    q("button").onclick = () => {
      state = !state;
      const n = q("b"),
        a = q(".avatar");
      n.classList.toggle("pencil", !state);
      a.style.borderStyle = state ? "solid" : "dashed";
      a.innerHTML = state ? tick : I("flight");
      if (state) ink(q("path"));
      c.soften(a);
      motion(
        n,
        [
          { transform: "skewX(" + (state ? -10 : 10) + "deg)", opacity: 0.62 },
          { transform: "skewX(0)", opacity: 1 },
        ],
        "standard",
      );
      q(".face").textContent = state ? "Annuler" : "C’est fait";
    };
    return script("button", 1300, "button", 900);
  }
  if (id === "quiet" || id === "amount") {
    const quiet = id === "quiet";
    show(
      box(
        '<div class="row spread">' +
          (quiet ? "Compte courant" : "Marge prévue") +
          '<b class="num">' +
          (quiet ? "1 482,35 €" : "93,20 €") +
          "</b></div>" +
          btn(quiet ? "Actualiser" : "Modifier", "chip"),
        "stack",
      ),
    );
    q("button").onclick = () => {
      state = !state;
      const b = q("b");
      b.textContent = money(
        (quiet ? 148235 : 9320) + (state ? (quiet ? -1200 : 2000) : 0),
      );
      if (quiet) c.soften(b);
      else {
        enter(b, state ? 4 : -4);
        motion(
          b,
          [
            { background: "var(--yellow)", color: "#1a1b24" },
            { background: "transparent", color: "var(--ink)" },
          ],
          "slowFx",
          115,
          234,
          true,
        );
      }
    };
    return script("button", 1200, "button", 750);
  }
  if (id === "chart") {
    const values = [78000, 62000, 84000, 52000, 69000, 43000];
    show(
      box(
        '<div class="row spread"><b>Dépenses</b><span class="num">430,00 €</span></div><div class="chart">' +
          ["Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."]
            .map((m, i) =>
              btn(
                '<i style="height:' +
                  Math.floor(values[i] / 1200) +
                  '%"></i>' +
                  m,
                "",
                'aria-label="' +
                  m +
                  " " +
                  money(values[i]) +
                  '" aria-pressed="' +
                  (i === 5) +
                  '"',
              ),
            )
            .join("") +
          "</div>",
        "stack",
      ),
    );
    const bars = all("button");
    function preview(i) {
      const label = q(".num"),
        value = money(values[i]);
      if (label.textContent === value) return;
      label.textContent = value;
      c.soften(label);
    }
    idx = 5;
    bars.forEach((b, i) => {
      b.onfocus = b.onpointerenter = () => preview(i);
      b.onblur = b.onpointerleave = () => preview(idx);
      b.onclick = () => {
        idx = i;
        bars.forEach((s, j) => s.setAttribute("aria-pressed", j === i));
        preview(i);
        if (!reduced)
          motion(
            $("i", b),
            [{ scale: "1 1" }, { scale: "1 .94" }, { scale: "1 1" }],
            "standard",
          );
      };
    });
    return script(
      () =>
        all("i").forEach((n, i) =>
          motion(
            n,
            [{ scale: "1 0" }, { scale: "1 1" }],
            "standard",
            Math.min(i, T.cap - 1) * T.list,
          ),
        ),
      700,
      () => click(bars[2]),
      950,
      () => click(bars[5]),
      850,
    );
  }
  if (id === "year") {
    show(
      box(
        '<div class="focusLine">' +
          ["Oct.", "Nov.", "Déc."]
            .map((v, i) =>
              btn(
                "<span>" +
                  v +
                  "</span><span>" +
                  (i < 2 ? "64 €" : "<em>80 €</em>") +
                  "</span>",
                "choice",
                'aria-pressed="' + !i + '"',
              ),
            )
            .join("") +
          "</div><small>Octobre · Activité</small>",
        "stack",
      ),
    );
    const list = all("button");
    list.forEach((b, i) => {
      b.onclick = () => {
        list.forEach((m) => m.setAttribute("aria-pressed", m === b));
        q("small").textContent = [
          "Octobre · Activité",
          "Novembre · Activité",
          "Décembre · Modifier la ligne",
        ][i];
        c.soften(q("small"));
      };
      b.onkeydown = (e) => {
        if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
          e.preventDefault();
          list[(i + (e.key === "ArrowRight" ? 1 : 2)) % 3].focus();
        }
      };
    });
    return script(
      () => click(list[1]),
      850,
      () => click(list[2]),
      900,
    );
  }
  if (id === "instalment") {
    idx = 2;
    show(
      box(
        '<div class="row spread"><b>Ordinateur</b><span>2 sur 4</span></div><div class="row">' +
          [1, 2, 3, 4]
            .map(
              (i) =>
                '<div class="meter wide"><i style="width:' +
                (i <= 2 ? 100 : 0) +
                '%"></i></div>',
            )
            .join("") +
          "</div>" +
          btn("Valider", "chip"),
        "stack",
      ),
    );
    q("button").onclick = () => {
      const next = idx === 4 ? 2 : idx + 1;
      all("i").forEach((n, i) => {
        const b = i < next ? "100%" : "0%";
        if (n.style.width !== b) c.settle(n, { width: b });
      });
      idx = next;
      q(".row span").textContent = idx + " sur 4";
      q("button").textContent = idx === 4 ? "Annuler" : "Valider";
    };
    return script("button", 800, "button", 1150);
  }
  const over = id === "over";
  show(
    box(
      '<div class="row spread"><b>' +
        (over ? "Sorties" : "Voyage") +
        '</b><span class="num"></span></div><div class="meter"><i></i>' +
        (over ? '<i class="excess"></i>' : "") +
        "</div>" +
        btn("", "chip"),
      "stack",
    ),
  );
  function update(anim) {
    const val = over ? (state ? 8000 : 5000) : state ? 220000 : 180000;
    q(".num").textContent = over
      ? state
        ? "20 € de plus"
        : "50 € sur 60 €"
      : state
        ? "2 200 € sur 3 000 €"
        : "1 800 € sur 3 000 €";
    q("button").textContent = state ? "Annuler" : over ? "+ 30 €" : "+ 400 €";
    all("i").forEach((n, i) => {
      const next =
        (over
          ? (i ? Math.max(0, val - 6000) : Math.min(6000, val)) / 80
          : val / 3000) + "%";
      if (anim)
        c.settle(
          n,
          { width: next },
          "standard",
          over && (i ? state : !state) ? 105 : 0,
        );
      else n.style.width = next;
    });
  }
  update(false);
  q("button").onclick = () => {
    state = !state;
    update(true);
  };
  return script("button", 1200, "button", 900);
}

function statusExample(c) {
  const {
    show,
    center,
    el,
    q,
    all,
    motion,
    fade,
    ink,
    pop,
    spin,
    script,
    click,
    enter,
    wait,
    after,
    spec: { id },
  } = c;
  let v = 0,
    step = 1;
  if (id === "loader" || id === "refresh") {
    const refresh = id === "refresh";
    const points = (n) =>
      Array.from({ length: 64 }, (_, i) => {
        const a = (i / 32) * Math.PI,
          r = 17 + (n === 0 ? 0 : 3 * Math.sin(a * (n + 2)));
        return [
          (24 + r * Math.cos(a)).toFixed(2),
          (24 + r * Math.sin(a)).toFixed(2),
        ].join(",");
      }).join(" ");
    const shape =
      '<svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true"><polygon fill="currentColor" points="' +
      points(2) +
      '"/></svg>';
    show(
      btn(
        shape + "<span>" + (refresh ? "Actualiser" : "Charger") + "</span>",
        "stack accent " + (refresh ? "box" : ""),
        'style="justify-items:center;justify-self:center;gap:4px;width:144px"',
      ),
      "stack",
    );
    const b = q("button"),
      svg = q("svg"),
      poly = q("polygon");
    b.onclick = async () => {
      if (b.hasAttribute("aria-busy")) return;
      b.setAttribute("aria-busy", "true");
      const seq = ++v;
      q("span").textContent = "Chargement…";
      spin(svg, 2);
      if (!reduced) {
        // Use the rotation clock for the morph. Holding playback freezes both.
        const silhouettes = Array.from({ length: 7 }, (_, i) =>
          points((i + 2) % 7)
            .split(" ")
            .map((p) => p.split(",").map(Number)),
        );
        const timer = motion(
          poly,
          [{ opacity: 1 }, { opacity: 1 }],
          "spin",
          0,
          2000,
        );
        const frame = () => {
          if (seq !== v || !c.valid() || timer.playState === "idle") return;
          const time = 7 * Math.min(1, (timer.currentTime || 0) / 2000),
            i = Math.floor(time);
          const f = (1 - Math.cos((time - i) * Math.PI)) / 2;
          const a = silhouettes[i % 7],
            b = silhouettes[(i + 1) % 7];
          poly.setAttribute(
            "points",
            a
              .map(
                ([x, y], j) =>
                  x + (b[j][0] - x) * f + "," + (y + (b[j][1] - y) * f),
              )
              .join(" "),
          );
          if (time < 7) requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      }
      if (!(await wait(2000))) return;
      if (seq === v) {
        b.removeAttribute("aria-busy");
        q("span").textContent = refresh ? "Actualisé" : "Terminé";
        c.soften(q("span"));
        after(700, () => {
          if (v === seq)
            q("span").textContent = refresh ? "Actualiser" : "Charger";
        });
      }
    };
    if (refresh)
      drag(
        c,
        b,
        "y",
        (d) => {
          if (b.hasAttribute("aria-busy")) return;
          b.getAnimations()
            .filter((a) => a.isSettle)
            .forEach((a) => a.cancel());
          b.style.translate = "0 " + Math.max(0, Math.min(d / 2, 32)) + "px";
        },
        (d) => {
          c.settle(b, { translate: "0px 0" }, "sheet");
          if (d > 50) click(b);
        },
      );
    return script("button", 3750);
  }
  if (id === "splash") {
    center(
      btn(
        '<svg viewBox="0 0 104 110" width="104" height="110" aria-hidden="true"><circle cx="52" cy="12" r="11" fill="#ffe255" style="opacity:0"/><g fill="#3a47e7"><path d="M17 56Q17 51 24 51L80 47Q87 47 87 54V69A35 35 0 0 1 17 69Z"/><path class="lip" d="M22 40L82 36" stroke="#ffe255" stroke-width="10" stroke-linecap="round"/></g></svg>',
        "circle",
        'aria-label="Lancer Pocket"',
      ),
    );

    q("button").onclick = () => {
      if (reduced) {
        q(".lip").style.opacity = "0";
        c.soften(q("svg"));
        return;
      }
      q(".lip").style.opacity = "";
      if (q("g").getAnimations().length) return;
      motion(
        q("circle"),
        [
          { opacity: 0, translate: "0 0" },
          { opacity: 1, translate: "0 0", offset: 0.2 },
          { opacity: 1, translate: "0 56px" },
        ],
        "drop",
        0,
        750,
      );
      motion(
        q(".lip"),
        [
          { opacity: 1 },
          { opacity: 0, offset: 0.12 },
          { opacity: 0, offset: 0.56 },
          { opacity: 1 },
        ],
        "spin",
        0,
        940,
      );
      motion(
        q(".lip"),
        [
          { strokeDasharray: 70, strokeDashoffset: 0 },
          { strokeDasharray: 70, strokeDashoffset: 70, offset: 0.16 },
          { strokeDasharray: 70, strokeDashoffset: 70, offset: 0.58 },
          { strokeDasharray: 70, strokeDashoffset: 0 },
        ],
        "spin",
        0,
        940,
      );
      motion(
        q("g"),
        [{ translate: "0 0" }, { translate: "0 6px" }, { translate: "0 0" }],
        "fast",
        750,
        200,
      );
    };
    return script("button", 1850);
  }
  if (id === "progress") {
    show(
      box(
        '<div class="row spread">Envoi chiffré<b>0 %</b></div><div class="meter"><i style="width:0"></i></div>' +
          btn("Activer", "chip"),
        "stack",
      ),
    );
    q("button").onclick = async () => {
      const b = q("button");
      if (b.hasAttribute("aria-busy")) return;
      b.setAttribute("aria-busy", "true");
      const seq = ++v,
        n = q("i");
      b.textContent = "Envoi…";
      for (const pct of [0, 18, 42, 66, 92, 100]) {
        c.settle(n, { width: pct + "%" });
        q("b").textContent = pct + " %";
        if (!(await wait(320)) || v !== seq) return;
      }
      b.removeAttribute("aria-busy");
      b.textContent = "Synchronisation activée";
      c.soften(b);
    };
    return script("button", 2650);
  }
  if (id === "code") {
    const build = () => {
      let cells = "";
      for (let i = 0; i < 81; i++)
        if ((i * 37 + v * 17) % 19 < 9)
          cells +=
            '<rect x="' +
            (i % 9) +
            '" y="' +
            Math.floor(i / 9) +
            '" width="1" height="1" rx=".15"/>';
      show(
        box(
          '<svg viewBox="0 0 9 9" width="73" height="73" fill="currentColor" aria-hidden="true">' +
            cells +
            "</svg><small>" +
            (v ? "Exemple · 5 min" : "Code expiré") +
            "</small>" +
            btn("Nouveau code", "chip"),
          "stack mid sampleCode",
        ),
      );
      q("button").onclick = () => {
        const b = q("button");
        if (b.hasAttribute("aria-busy")) return;
        b.setAttribute("aria-busy", "true");
        c.depart(q("svg")).onfinish = () => {
          const focused = b === document.activeElement;
          v++;
          build();
          fade(q("svg"));
          if (focused) handoff(el);
        };
      };
    };
    build();
    return script("button", 1200);
  }
  if (id === "step") {
    show(
      box(
        '<div class="row spread">' +
          round("arrow_back", "Retour") +
          "<b>Étape 1 sur 4</b>" +
          round("arrow_forward", "Continuer") +
          '</div><div class="steps"><i></i></div>',
        "stack",
      ),
    );
    const change = (k) => {
      const to = Math.max(0, Math.min(3, step - 1 + k)),
        n = q(".steps i");
      if (step === to + 1) return;
      c.settle(n, { translate: to * 100 + "% 0" }, "medium");
      step = to + 1;
      q("b").textContent = "Étape " + step + " sur 4";
    };
    all("button").forEach((b, i) => (b.onclick = () => change(i ? 1 : -1)));
    return script(
      "button:last-child",
      780,
      "button:last-child",
      810,
      "button:first-child",
      850,
    );
  }
  if (id === "unlock") {
    const paint = (phase) => {
      show(
        box(
          '<div class="mid">' +
            I(phase === 2 ? "check" : "lock", 31) +
            "</div><b>" +
            ["Pocket est verrouillé", "Déverrouiller Pocket", "Accueil"][
              phase
            ] +
            "</b>" +
            (phase === 1
              ? '<div class="row spread" style="height:47px">' +
                btn("Annuler") +
                btn("Confirmer") +
                "</div>"
              : base(phase === 2 ? "Verrouiller Pocket" : "Déverrouiller")),
          "stack mid",
        ),
      );
      all("button").forEach(
        (b, i) =>
          (b.onclick = () => {
            const focused = el.contains(document.activeElement);
            paint(phase === 1 ? (i ? 2 : 0) : phase ? 0 : 1);
            c.soften(q("b"));
            c.soften(q(".box").lastElementChild);
            if (phase === 1 && i) pop(q(".sym"));
            if (focused) handoff(el);
          }),
      );
    };
    paint(0);
    return script("button", 950, "button:last-child", 950);
  }
  if (!["finish", "close"].includes(id)) throw Error("Missing example " + id);
  const close = id === "close";
  show(
    box(
      '<div class="row" style="justify-content:center"><b>' +
        (close ? "Novembre" : "Point de la semaine") +
        "</b><span></span></div>" +
        base(close ? "Clôturer novembre" : "Terminer") +
        '<small style="visibility:hidden"></small>',
      "stack mid endState",
    ),
  );
  q("button").onclick = () => {
    const done = q("small").style.visibility === "hidden";
    q(".row span").innerHTML = done ? tick : "";
    q("small").style.visibility = done ? "visible" : "hidden";
    q("small").textContent = close
      ? "126,40 € vers Voyage"
      : "Semaine terminée";
    q(".face").textContent = done
      ? close
        ? "Rouvrir"
        : "Fermer"
      : close
        ? "Clôturer novembre"
        : "Terminer";
    if (done) {
      ink(q("path"));
      enter(q("small"), 4);
    } else fade(q("b"));
  };
  return script("button", 1600);
}

function swipeExample(c, full) {
  const { show, q, el, script, click, enter, motion, after, synthetic } = c;
  let deleted = false,
    version = 0;
  const web = platform === "w";
  const build = (restore = false) => {
    show(
      (full
        ? '<div class="row spread"><b class="flowTitle">Activité</b><span>Décembre</span></div><b>Aujourd’hui</b>'
        : "") +
        (deleted
          ? ""
          : '<div class="swipe">' +
            btn(I("delete"), "bin", 'aria-label="Supprimer la dépense"') +
            btn(
              avatar("shopping_cart", "green") +
                '<span style="flex:1">Courses<small>Carrefour</small></span><b>−4,20 €</b>',
              "item",
            ) +
            "</div>") +
        (full
          ? box(line("bakery_dining", "Boulangerie", "−3,50 €", "orange")) +
            box(line("train", "Transport", "−12 €"))
          : "") +
        '<div class="actionSlot">' +
        (deleted
          ? snack("Dépense supprimée")
          : btn(I("delete", 17) + "Supprimer", "chip")) +
        "</div>",
      full ? "stack activityDemo" : "stack swipeDemo",
    );
    if (deleted) {
      enter(q(".snackbar"), T.snack);
      q("button").onclick = () => {
        deleted = false;
        build(true);
        if (!synthetic()) q(".item").focus({ preventScroll: true });
      };
      return;
    }
    const row = q(".item"),
      bin = q(".bin"),
      wrap = q(".swipe"),
      relative = (d) => d / row.offsetWidth;
    let committing = false,
      origin = 0,
      tracking = false;
    if (restore) {
      if (!reduced)
        motion(
          wrap,
          [
            { height: "0px", marginBottom: "-10px" },
            { height: wrap.offsetHeight + "px", marginBottom: "0px" },
          ],
          "standard",
        );
      enter(row, 5, 45);
      c.soften(q(".chip"));
    }
    const threshold = (d) => {
      bin.style.scale = relative(d) <= -0.4 && !reduced ? T.threshold : 1;
    };
    const move = (d) => {
      if (committing) return;
      if (!tracking) {
        tracking = true;
        ++version;
        origin = row.getBoundingClientRect().x - wrap.getBoundingClientRect().x;
        row
          .getAnimations()
          .filter((a) => a.isSettle)
          .forEach((a) => a.cancel());
      }
      const x = Math.max(-row.offsetWidth, Math.min(0, origin + d));
      row.style.translate = x + "px 0";
      threshold(x);
    };
    function release(d) {
      if (committing) return;
      ++version;
      const remove = d < 0 && relative((tracking ? origin : 0) + d) <= -0.4;
      tracking = false;
      threshold(0);
      if (!remove) {
        c.settle(row, { translate: "0px 0" }, "fast");
        return;
      }
      committing = true;
      const focused = el.contains(document.activeElement);
      c.depart(row, { translate: web ? "0px 0" : "-100% 0" });
      c.depart(wrap, { height: "0px", marginBottom: "-10px" }).onfinish =
        () => {
          deleted = true;
          build();
          if (focused) handoff(q(".snackbar"));
        };
    }
    if (!web) drag(c, row, "x", move, release);
    bin.onclick = q(".chip").onclick = () => release(-row.offsetWidth);
    row.onclick = () => {
      if (web) {
        q(".chip").focus({ preventScroll: true });
        c.soften(q(".chip"));
      } else wrap.demo(0.27, false);
    };
    wrap.demo = (amount, commit) => {
      if (committing) return;
      const x = -row.offsetWidth * amount,
        token = ++version;
      c.settle(row, { translate: x + "px 0" });
      after(curves.fade.ms, () => {
        if (version === token) threshold(x);
      });
      after(375, () => {
        if (version === token) release(commit ? x : 0);
      });
    };
  };
  build();
  return web
    ? script(".chip", 1450, ".snackbar button", 1250)
    : script(
        () => q(".swipe").demo(0.26, false),
        950,
        () => q(".swipe").demo(0.55, true),
        1500,
        ".snackbar button",
        1250,
      );
}
function flow(c) {
  const {
    show,
    el,
    q,
    all,
    enter,
    motion,
    fade,
    pop,
    ink,
    spin,
    script,
    click,
    wait,
    after,
    synthetic,
    spec: { id },
  } = c;
  if (id === "activityFlow") return swipeExample(c, true);
  let amount = 420,
    version = 0;
  const heading =
    '<div class="row spread"><b class="flowTitle">Accueil</b><span class="underlined">Décembre</span></div>';
  if (id === "quickFlow") {
    const desktop = platform === "w";
    const choices = () =>
      "<b>C’était quoi ?</b>" +
      ["Courses", "Boulangerie", "Sans nom, hors plan"]
        .map((v, i) =>
          btn(
            avatar(
              ["shopping_cart", "bakery_dining", "receipt"][i],
              ["green", "orange", ""][i],
            ) +
              "<span>" +
              v +
              "</span>",
            "menuRow",
            'data-choice="' + i + '"',
          ),
        )
        .join("");
    function home(saved = false, choice = 0) {
      const n = saved ? 78565 - amount : 78565,
        prev = saved ? 78565 : 78565 - amount;
      show(
        heading +
          hero(n) +
          box(
            '<div class="row spread"><span>Par jour</span><b>' +
              money(Math.max(0, Math.floor(n / 26))) +
              '</b></div><div class="row spread"><span>Cette semaine</span><b>' +
              money(Math.max(0, Math.floor((n * 4) / 26))) +
              "</b></div>",
            "stack totals",
          ) +
          '<div class="noticeSlot">' +
          (saved
            ? snack(
                choice === 0
                  ? amount > 1300
                    ? "Courses : " + money(amount - 1300) + " de dépassement"
                    : "Courses : reste " + money(1300 - amount)
                  : choice === 1
                    ? "Boulangerie enregistrée"
                    : "Dépense enregistrée",
              )
            : "") +
          "</div>" +
          '<div class="row" style="justify-content:flex-end">' +
          fab("small") +
          "</div>",
        "stack",
      );
      if (n <= 0) q(".amountText").classList.add("nonpositive");
      if (saved) {
        drawDigits(c, q(".amountText"), prev, n);
        c.soften(q(".totals"));
        pop(q(".fab"));
        c.soften(q(".hero"));
        enter(q(".snackbar"), T.snack);
        q(".snackbar button").onclick = () => {
          drawDigits(c, q(".amountText"), n, 78565);
          q(".amountText").classList.remove("nonpositive");
          all(".totals b").forEach((b, j) => {
            b.textContent = money(Math.floor((78565 * (j ? 4 : 1)) / 26));
            c.soften(b);
          });
          const message = q(".snackbar");
          message.inert = true;
          c.depart(message, { translate: "0 6px" }).onfinish = () =>
            message.remove();
          if (!synthetic()) q(".fab").focus({ preventScroll: true });
        };
      }
      q(".fab").onclick = () => begin();
    }
    function bind() {
      all("[data-choice]").forEach(
        (b, i) =>
          (b.onclick = () => {
            if (desktop) {
              const raw = q("input").value.replace(",", ".");
              if (!/^\d{1,5}(\.\d{0,2})?$/.test(raw) || Number(raw) <= 0) {
                q(".error").textContent = "Indique un montant";
                return;
              }
              const [a, d = ""] = raw.split(".");
              amount = Number(a) * 100 + Number(d.padEnd(2, "0"));
            }
            const token = ++version;
            el.inert = true;
            const leaving = c.depart(el, {
              transform: desktop
                ? "scale(" + T.dialog + ")"
                : "translate(24%,24%) scale(.46)",
            });
            leaving.onfinish = () => {
              leaving.cancel();
              el.inert = false;
              if (token === version) home(true, i);
            };
          }),
      );
    }
    function begin(initial = "", back = false) {
      if (desktop) {
        show(
          box(
            '<div class="row spread"><b>Nouvelle dépense</b>' +
              round("close", "Fermer", "cancel") +
              '</div><label class="field">Montant<span><input inputmode="decimal" aria-label="Montant" placeholder="0,00 €"></span></label><div class="error" role="status"></div>' +
              choices(),
            "stack",
          ),
          "stack",
        );
        bind();
        q("input").onkeydown = (e) => {
          if (e.key === "Enter" || e.key === "ArrowDown") {
            e.preventDefault();
            q("[data-choice]").focus({ preventScroll: true });
          }
        };
        q("input").oninput = () => (q(".error").textContent = "");
        if (!synthetic()) q("input").focus({ preventScroll: true });
        all("[data-choice]").forEach(
          (b, i) =>
            (b.onkeydown = (e) => {
              if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
              e.preventDefault();
              const choices = all("[data-choice]");
              const next = i + (e.key === "ArrowDown" ? 1 : -1);
              (next < 0
                ? q("input")
                : choices[Math.min(choices.length - 1, next)]
              ).focus({
                preventScroll: true,
              });
            }),
        );
      } else
        amountPad(
          c,
          (value, typed) => {
            amount = value;
            show(
              box(
                '<div class="row">' +
                  round("arrow_back", "Retour", "return") +
                  '<b class="digits">' +
                  money(value) +
                  "</b></div>" +
                  choices(),
                "stack",
              ),
            );
            q(".return").onclick = () => begin(typed, true);
            bind();
            enter(el, 8);
          },
          initial,
        );
      q(".cancel").onclick = () => {
        home();
        c.soften(el);
      };
      if (back) {
        enter(el, 5);
        return;
      }
      motion(
        el,
        [
          {
            opacity: 0,
            transform: desktop
              ? "scale(" + T.dialog + ")"
              : "translate(25%,25%) scale(.4)",
          },
          { opacity: 1, transform: "none" },
        ],
        desktop ? "medium" : "slow",
      );
    }
    home();
    return desktop
      ? script(
          ".fab",
          550,
          () => (q("input").value = "4,20"),
          650,
          "[data-choice]",
          2100,
          ".snackbar button",
          1150,
        )
      : script(
          ".fab",
          480,
          '[data-k="4"]',
          225,
          '[data-k=","]',
          210,
          '[data-k="2"]',
          210,
          '[data-k="0"]',
          420,
          "[data-k=go]",
          820,
          "[data-choice]",
          2050,
          ".snackbar button",
          1300,
        );
  }
  if (id === "paymentFlow") {
    const build = (paid = false, undo = false) => {
      const value = 78565 + 6800 - amount;
      const previousHero = undo ? q(".hero") : null;
      show(
        heading +
          hero(paid ? value : 78565) +
          '<div class="paymentSlot">' +
          (paid
            ? snack("Électricité validée : " + money(amount))
            : box(
                "<b>À venir</b>" +
                  line(
                    "bolt",
                    "Électricité",
                    '<span class="pencil">68 €</span>',
                    "orange",
                    "Aujourd’hui",
                  ) +
                  base("Valider"),
                "stack",
              )) +
          "</div>",
        "stack",
      );
      if (previousHero) {
        q(".hero").replaceWith(previousHero);
        q(".amountText").classList.remove("nonpositive");
      }
      if (paid || undo)
        drawDigits(
          c,
          q(".amountText"),
          paid ? 78565 : value,
          paid ? value : 78565,
        );
      if (paid) {
        if (value <= 0) q(".amountText").classList.add("nonpositive");
        enter(q(".snackbar"), T.snack);
        q("button").onclick = () => build(false, true);
      } else {
        if (undo) enter(q(".paymentSlot"), 6);
        q("button").onclick = edit;
      }
    };
    function edit() {
      show(
        box(
          '<div class="row spread"><b>Électricité</b>' +
            round("close", "Fermer") +
            '</div><label class="field">Montant<span><input aria-label="Montant" inputmode="decimal" value="68,00">€</span></label><p class="error" role="status"></p><small>Compte courant · Aujourd’hui</small>' +
            base("Valider"),
          "stack sheetBody",
        ),
      );
      enter(el, 24);
      q(".round").onclick = () => {
        build();
        c.soften(el);
      };
      q("input").oninput = () => (q(".error").textContent = "");
      q("input").onkeydown = (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          click(".base");
        }
      };
      q(".base").onclick = async () => {
        const val = q("input").value.replace(",", ".");
        if (!/^\d{1,5}(\.\d{0,2})?$/.test(val) || Number(val) <= 0) {
          q(".error").textContent = "Indique un montant";
          return;
        }
        const [a, d = ""] = val.split(".");
        amount = Number(a) * 100 + Number(d.padEnd(2, "0"));
        show(
          box(
            line("bolt", "Électricité", money(amount), "orange") +
              '<div class="paymentCheck accent">' +
              tick +
              "</div>",
            "stack",
          ),
        );
        c.soften(q(".box"));
        ink(q("path"));
        motion(
          q(".num"),
          [
            { transform: "skewX(-10deg)", opacity: 0.55 },
            { transform: "skewX(0deg)", opacity: 1 },
          ],
          "standard",
        );
        if (await wait(430)) {
          build(true);
          c.soften(q(".hero"));
        }
      };
    }
    build();
    return script(
      ".base",
      850,
      () => {
        q("input").value = "71,20";
        c.soften(q("input"));
      },
      750,
      ".base",
      2250,
      ".snackbar button",
      1300,
    );
  }
  if (id === "offlineFlow") {
    function draw(i) {
      const icons = ["cloud_off", "cloud_off", "sync", "cloud"];
      const words = [
        "Hors connexion",
        "1 modification à envoyer",
        "Synchronisation…",
        "Synchronisé",
      ];
      show(
        box(
          '<div class="row">' +
            avatar(icons[i]) +
            "<b>" +
            words[i] +
            "</b></div>" +
            food() +
            '<div class="syncNote">' +
            (i === 1
              ? '<p class="snackbar">Enregistrée ' +
                (platform === "w" ? "dans ce navigateur" : "sur le téléphone") +
                ". Envoi dès que possible.</p>"
              : "") +
            '</div><div class="syncAction">' +
            (i === 2
              ? '<div class="meter"><i style="width:100%"></i></div>'
              : base(
                  ["Enregistrer", "Se reconnecter", "", "Recommencer"][i],
                  i === 3 ? "secondary" : "",
                )) +
            "</div>",
          "stack",
        ),
      );
      if (i) c.soften(q(".row"));
      if (i === 1) enter(q(".snackbar"), 8);
      if (i === 3) c.soften(q(".base"));
      if (i === 2) {
        if (!reduced)
          motion(
            q(".sym"),
            [{ rotate: "0deg" }, { rotate: "720deg" }],
            "spin",
            0,
            1650,
          );
        motion(q("i"), [{ width: 0 }, { width: "100%" }], "fade", 0, 1650);
        after(1650, () => draw(3));
      } else q("button").onclick = () => draw((i + 1) % 4);
    }
    draw(0);
    return script("button", 1500, "button", 2900);
  }
}

function readDay({ show, q, on, script }) {
  const points = [
    ["Hier", "1 698,35 €", "Aucun mouvement", 20],
    ["Aujourd’hui", "1 482,35 €", "Prêt auto −216 €", 39],
    ["Demain", "1 414,35 €", "Électricité −68 €", 46],
    ["12 décembre", "1 398,36 €", "Téléphone −15,99 €", 49],
  ];
  show(`<div class="readPocket">
    <span></span><strong></strong>
    <div role="slider" aria-label="Compte courant, jour par jour" aria-valuemin="0" aria-valuemax="3" tabindex="0">
      <svg viewBox="0 0 270 70" aria-hidden="true">
        <path d="M0 20 H90 V39" fill="none" stroke="white" stroke-width="2.5"/>
        <path d="M90 39 H180 V46 H270 V49" fill="none" stroke="white" stroke-width="2" stroke-dasharray="2 4"/>
        <circle cx="90" cy="39" r="7" fill="var(--yellow)" />
        <circle class="reader" r="7" fill="white" stroke="#ffffff55" stroke-width="7" />
      </svg>
    </div><small></small></div>`);
  const slider = q('[role="slider"]');
  let pinned = null,
    start,
    current;
  function read(i) {
    current = Math.max(0, Math.min(points.length - 1, i));
    const [day, value, items, y] = points[current];
    q("span").textContent = day;
    q("strong").textContent = value;
    q("strong").style.fontStyle = current > 1 ? "italic" : "";
    q("small").textContent = items;
    q(".reader").setAttribute("cx", current * 90);
    q(".reader").setAttribute("cy", y);
    q(".reader").style.display = current === 1 ? "none" : "";
    slider.setAttribute("aria-valuenow", current);
    slider.setAttribute("aria-valuetext", [day, value, items].join(", "));
  }
  function reset() {
    start = pinned = null;
    read(1);
  }
  function at(e) {
    const rect = slider.getBoundingClientRect();
    return Math.round((3 * (e.clientX - rect.left)) / rect.width);
  }
  on(slider, "pointerdown", (e) => {
    if (!e.isPrimary) return;
    start = { x: e.clientX, id: e.pointerId, drag: false };
    slider.setPointerCapture(e.pointerId);
  });
  on(slider, "pointermove", (e) => {
    if (start?.id === e.pointerId) {
      if (Math.abs(e.clientX - start.x) >= 6) start.drag = true;
      if (start.drag) read(at(e));
    } else if (e.pointerType === "mouse" && pinned === null) read(at(e));
  });
  on(slider, "pointerup", (e) => {
    if (start?.id !== e.pointerId) return;
    if (start.drag || pinned === at(e)) return reset();
    start = null;
    pinned = at(e);
    read(pinned);
  });
  on(slider, "pointerleave", () => {
    if (!start && pinned === null) reset();
  });
  on(slider, "pointercancel", reset);
  on(slider, "blur", reset);
  on(document, "pointerdown", (e) => {
    if (!slider.contains(e.target)) reset();
  });
  on(slider, "keydown", (e) => {
    const next = {
      ArrowRight: current + 1,
      ArrowUp: current + 1,
      ArrowLeft: current - 1,
      ArrowDown: current - 1,
      Home: 0,
      PageDown: 0,
      End: 3,
      PageUp: 3,
    }[e.key];
    if (e.key === "Escape") return reset();
    if (next === undefined) return;
    e.preventDefault();
    read(next);
    pinned = current;
  });
  reset();
  return script(
    () => read(0),
    650,
    () => read(2),
    650,
    reset,
    550,
    () => read(3),
    950,
    reset,
  );
}

function laterLevel({ show, q, settle, script }) {
  show(
    `<div class="trialPot" aria-hidden="true"><div></div><i></i>${I("flight", 28)}</div>
    <div class="trialText">Voyage · 1 800 €<div>${base("−", "", "aria-label=Réduire")}<strong>200 €</strong>${base("+", "", "aria-label=Augmenter")}</div>
    <span aria-live="polite">2 820 € en juin</span></div>`,
    "trial",
  );
  let monthly = 200;
  function change(delta) {
    monthly = Math.max(10, monthly + delta);
    const total = 1620 + monthly * 6;
    q("strong").textContent = monthly + " €";
    q(".trialText > span").textContent =
      total.toLocaleString("fr-FR") + " € en juin";
    q("button").disabled = monthly === 10;
    settle(q(".trialPot div"), { height: Math.min(100, total / 30) + "%" });
  }
  q("button").onclick = () => change(-10);
  q("button:last-of-type").onclick = () => change(10);
  return script(
    () => change(-10),
    380,
    () => change(-10),
    400,
    () => change(10),
    600,
    () => change(10),
    550,
  );
}
