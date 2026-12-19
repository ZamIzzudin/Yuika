"use client";
// P2-QUA-1 (split dari DesignCanvas.tsx): panel properties shape —
// semua field edit (name/geometry/fill/stroke/text/font/interaction
// prototype). Murni presentasi: onChange patch, tanpa state sendiri.
import { Trash } from "@phosphor-icons/react";
import type { DesignFile, DesignShape } from "@yuika/core/design";
import { FONT_BANK, ICON_CATEGORIES } from "@yuika/core/design/client";
import { Button, Dropdown } from "@/components/ui";
import { iconUrl } from "@/lib/iconAssets";
import { R } from "./geometry";

export function ShapeProps({
  shape,
  file,
  pageId,
  onChange,
  onUseAsBackground,
  onPickBackground,
}: {
  shape: DesignShape;
  file: DesignFile;
  pageId: string;
  onChange: (patch: Partial<DesignShape>) => void;
  onUseAsBackground?: () => void;
  onPickBackground?: () => void;
}): React.ReactElement {
  // D91: label DI ATAS input (bukan samping) — layout stabil, tanpa overflow.
  const label =
    "mb-1 block text-[11px] font-medium uppercase tracking-wide text-dim";
  const input =
    "w-full rounded border border-line bg-inset px-2 py-1.5 text-[13px]";
  const fill = shape.fills[0]?.color ?? "#000000";
  const page = file.pages.find((p) => p.id === pageId) ?? null;
  const pageShapes = page ? Object.values(page.shapes) : [];
  const it = shape.interaction; // konst lokal supaya narrowing union bertahan di closure
  return (
    <div className="flex flex-col gap-3 text-[13px]">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-accent">
        {shape.type}
      </div>
      <label>
        <span className={label}>Name</span>
        <input
          className={input}
          value={shape.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </label>
      {/* D103: icon — pilih nama dari bank + preview warna fill */}
      {shape.type === "icon" && (
        <label>
          <span className={label}>Icon</span>
          <div className="flex items-center gap-2">
            {(() => {
              const u = iconUrl(shape.icon, shape.fills[0]?.color ?? "#a1a1aa");
              return u ? (
                <img src={u} alt="" aria-hidden className="size-5 shrink-0" />
              ) : null;
            })()}
            <Dropdown
              value={shape.icon}
              menuClassName="w-56"
              options={ICON_CATEGORIES.flatMap((c) =>
                c.icons.map((i) => ({ value: i, label: i, title: c.name })),
              )}
              onChange={(v) => onChange({ icon: v } as Partial<DesignShape>)}
            />
          </div>
        </label>
      )}
      {/* D92 (#11/#12): image — fit + tombol jadikan background frame */}
      {shape.type === "image" && (
        <>
          <label>
            <span className={label}>Fit</span>
            <Dropdown
              value={shape.fit ?? "cover"}
              options={[
                { value: "cover", label: "Cover" },
                { value: "contain", label: "Contain" },
                { value: "stretch", label: "Stretch" },
              ]}
              onChange={(v) => onChange({ fit: v } as Partial<DesignShape>)}
            />
          </label>
          <Button
            variant="ghost"
            className="w-full justify-center !py-1.5"
            title="Set this image as the background of its parent screen/frame"
            onClick={() => onUseAsBackground?.()}
          >
            Use as frame background
          </Button>
        </>
      )}
      {/* D92 (#12): frame — background image (cover, di atas warna fill) */}
      {shape.type === "frame" && (
        <div className="flex flex-col gap-1.5">
          <span className={label}>Background image</span>
          {shape.fills[0]?.image ? (
            <div className="flex items-center gap-2">
              <span
                className="min-w-0 flex-1 truncate text-[12px] text-dim"
                title={shape.fills[0].image}
              >
                {shape.fills[0].image.split("/").pop()}
              </span>
              <Button
                variant="ghost"
                className="!px-2 !py-1"
                title="Remove background image"
                onClick={() =>
                  onChange({
                    fills: [
                      {
                        ...(shape.fills[0] ?? { color: "#16161c", opacity: 1 }),
                      },
                    ].map(({ image: _img, ...rest }) => rest),
                  } as Partial<DesignShape>)
                }
              >
                <Trash size={13} />
              </Button>
            </div>
          ) : (
            <span className="text-[12px] text-dim">Solid color only.</span>
          )}
          <Button
            variant="ghost"
            className="w-full justify-center !py-1.5"
            title="Upload an image as this frame's background"
            onClick={() => onPickBackground?.()}
          >
            Upload background…
          </Button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {(["x", "y", "width", "height"] as const).map((k) => (
          <label key={k}>
            <span className={label}>{k}</span>
            <input
              type="number"
              className={input}
              value={R(shape[k])}
              onChange={(e) =>
                onChange({
                  [k]: Number(e.target.value),
                } as Partial<DesignShape>)
              }
            />
          </label>
        ))}
      </div>
      {shape.type !== "text" && (
        <label>
          <span className={label}>Fill</span>
          <input
            type="color"
            className="h-8 w-full cursor-pointer rounded border border-line bg-inset"
            value={fill}
            onChange={(e) =>
              onChange({
                fills: [
                  {
                    color: e.target.value,
                    opacity: shape.fills[0]?.opacity ?? 1,
                  },
                ],
              })
            }
          />
        </label>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label>
          <span className={label}>Stroke</span>
          <input
            type="color"
            className="h-8 w-full cursor-pointer rounded border border-line bg-inset"
            value={shape.stroke?.color ?? "#3a3a44"}
            onChange={(e) =>
              onChange({
                stroke: {
                  color: e.target.value,
                  width: shape.stroke?.width ?? 1,
                },
              })
            }
          />
        </label>
        <label>
          <span className={label}>Stroke width</span>
          <input
            type="number"
            min={0}
            className={input}
            value={shape.stroke?.width ?? 0}
            onChange={(e) =>
              onChange({
                stroke: {
                  color: shape.stroke?.color ?? "#3a3a44",
                  width: Number(e.target.value),
                },
              })
            }
          />
        </label>
      </div>
      {shape.type !== "text" && (
        <label>
          <span className={label}>Radius</span>
          <input
            type="number"
            min={0}
            max={200}
            className={input}
            value={shape.radius ?? 0}
            onChange={(e) => onChange({ radius: Number(e.target.value) })}
          />
        </label>
      )}
      {shape.type === "text" && (
        <>
          <label>
            <span className={label}>Font (Google Fonts)</span>
            <Dropdown
              value={shape.fontFamily ?? ""}
              options={[
                { value: "", label: "Default (system)" },
                ...FONT_BANK.map((f) => ({
                  value: f.family,
                  label: `${f.category} - ${f.family}`,
                  title: f.vibe,
                })),
              ]}
              onChange={(v) =>
                onChange({
                  fontFamily: v || undefined,
                } as Partial<DesignShape>)
              }
            />
          </label>
          <label>
            <span className={label}>Text</span>
            <textarea
              className="min-h-16 w-full resize-y rounded border border-line bg-inset px-2 py-1.5 text-[13px]"
              value={shape.text}
              onChange={(e) =>
                onChange({ text: e.target.value } as Partial<DesignShape>)
              }
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className={label}>Size</span>
              <input
                type="number"
                min={8}
                max={200}
                className={input}
                value={shape.fontSize}
                onChange={(e) =>
                  onChange({
                    fontSize: Number(e.target.value),
                  } as Partial<DesignShape>)
                }
              />
            </label>
            <label>
              <span className={label}>Weight</span>
              <input
                type="number"
                step={100}
                min={100}
                max={900}
                className={input}
                value={shape.fontWeight ?? 400}
                onChange={(e) =>
                  onChange({
                    fontWeight: Number(e.target.value),
                  } as Partial<DesignShape>)
                }
              />
            </label>
          </div>
          <label>
            <span className={label}>Color</span>
            <input
              type="color"
              className="h-8 w-full cursor-pointer rounded border border-line bg-inset"
              value={shape.color}
              onChange={(e) =>
                onChange({ color: e.target.value } as Partial<DesignShape>)
              }
            />
          </label>
          <label>
            <span className={label}>Align</span>
            <Dropdown
              value={shape.align ?? "left"}
              options={[
                { value: "left", label: "Left" },
                { value: "center", label: "Center" },
                { value: "right", label: "Right" },
              ]}
              onChange={(v) => onChange({ align: v } as Partial<DesignShape>)}
            />
          </label>
        </>
      )}
      <label>
        <span className={label}>
          Opacity · {Math.round((shape.opacity ?? 1) * 100)}%
        </span>
        <input
          type="range"
          min={0}
          max={100}
          className="w-full"
          value={Math.round((shape.opacity ?? 1) * 100)}
          onChange={(e) => onChange({ opacity: Number(e.target.value) / 100 })}
        />
      </label>
      <label className="flex cursor-pointer items-center justify-between gap-2">
        Hidden
        <input
          type="checkbox"
          checked={Boolean(shape.hidden)}
          onChange={(e) => onChange({ hidden: e.target.checked })}
        />
      </label>
      {shape.type === "frame" && !shape.parentId ? (
        <label
          className="flex cursor-pointer items-center justify-between gap-2"
          title="Root frames marked as screen appear in the prototype (Try it)"
        >
          Screen (prototype)
          <input
            type="checkbox"
            checked={Boolean(
              (shape as { isScreen?: boolean }).isScreen !== false,
            )}
            onChange={(e) =>
              onChange({ isScreen: e.target.checked } as Partial<DesignShape>)
            }
          />
        </label>
      ) : null}
      {shape.type === "frame" ? (
        <label
          className="flex cursor-pointer items-center justify-between gap-2"
          title="Scrollable in the prototype: content taller than the frame scrolls (wheel/touch). The editor still clips."
        >
          Scrollable (prototype)
          <input
            type="checkbox"
            checked={(shape as { scroll?: string }).scroll === "vertical"}
            onChange={(e) =>
              onChange(
                e.target.checked
                  ? ({ scroll: "vertical" } as Partial<DesignShape>)
                  : ({ scroll: null } as unknown as Partial<DesignShape>),
              )}
            />
          </label>
        ) : null}
      {/* D141 (Figma-like): wiring interaksi prototype — event, action,
          target/URL, transisi; per action field relevan saja. */}
      <div className="space-y-1.5">
        <span className={label}>Prototype interaction</span>
        <Dropdown
          value={it ? `${it.event}:${it.action}` : ""}
          options={[
            { value: "", label: "(none)" },
            { value: "click:navigate", label: "On click → Navigate" },
            { value: "click:open", label: "On click → Open overlay" },
            { value: "click:toggle", label: "On click → Toggle visibility" },
            { value: "click:back", label: "On click → Back" },
            { value: "click:url", label: "On click → Open URL" },
            { value: "hover:navigate", label: "On hover → Navigate" },
            { value: "hover:open", label: "On hover → Open overlay" },
            { value: "hover:toggle", label: "On hover → Toggle visibility" },
            { value: "hover:url", label: "On hover → Open URL" },
          ]}
          onChange={(v) => {
            if (!v) {
              onChange({ interaction: null } as unknown as Partial<DesignShape>);
              return;
            }
            const [ev, act] = v.split(":") as ["click" | "hover", string];
            const keepTarget = it && "target" in it ? it.target : "";
            const keepStyle = it && it.action === "open" ? it.style : undefined;
            const keepTransition = it && "transition" in it ? it.transition : undefined;
            const keepHref = it && it.action === "url" ? it.href : "";
            if (act === "navigate") {
              onChange({
                interaction: {
                  event: ev,
                  action: "navigate",
                  target: keepTarget,
                  ...(keepTransition ? { transition: keepTransition } : {}),
                },
              } as Partial<DesignShape>);
            } else if (act === "open") {
              onChange({
                interaction: {
                  event: ev,
                  action: "open",
                  target: keepTarget,
                  style: keepStyle ?? "sheet",
                  ...(keepTransition ? { transition: keepTransition } : {}),
                },
              } as Partial<DesignShape>);
            } else if (act === "toggle") {
              onChange({
                interaction: { event: ev, action: "toggle", target: keepTarget },
              } as Partial<DesignShape>);
            } else if (act === "back") {
              onChange({ interaction: { event: ev, action: "back" } } as Partial<DesignShape>);
            } else {
              onChange({
                interaction: { event: ev, action: "url", href: keepHref || "https://" },
              } as Partial<DesignShape>);
            }
          }}
        />
        {it && it.action !== "back" ? (
          it.action === "url" ? (
            <input
              className="w-full rounded-md2 border border-line bg-control px-2 py-1 text-caption text-primary"
              placeholder="https://example.com"
              defaultValue={it.href}
              onBlur={(e) => {
                const v = e.target.value.trim();
                onChange({
                  interaction: { event: it.event, action: "url", href: v },
                } as Partial<DesignShape>);
              }}
            />
          ) : it.action === "navigate" ? (
            <>
              <Dropdown
                value={it.target}
                options={[
                  { value: "", label: "Target screen…" },
                  ...file.pages.flatMap((pg) =>
                    pg.roots
                      .map((r) => pg.shapes[r])
                      .filter(
                        (sh): sh is DesignShape =>
                          Boolean(sh) && sh!.type === "frame",
                      )
                      .map((sh) => ({
                        value: sh.id,
                        label: `${pg.id === pageId ? "" : pg.name + " / "}${sh.name || "frame"}`,
                        title: "Navigate to frame",
                      })),
                  ),
                  ...file.pages
                    .filter((pg) => pg.id !== pageId)
                    .map((pg) => ({
                      value: pg.id,
                      label: `page: ${pg.name}`,
                      title: "Navigate to page",
                    })),
                ]}
                onChange={(v) => {
                  if (!v) return;
                  onChange({
                    interaction: {
                      event: it.event,
                      action: "navigate",
                      target: v,
                      ...(it.transition ? { transition: it.transition } : {}),
                    },
                  } as Partial<DesignShape>);
                }}
              />
              <Dropdown
                value={it.transition ?? ""}
                options={[
                  { value: "", label: "Transition: dissolve (default)" },
                  { value: "instant", label: "Transition: instant" },
                  { value: "slide-left", label: "Transition: slide left" },
                  { value: "slide-right", label: "Transition: slide right" },
                  { value: "slide-up", label: "Transition: slide up" },
                  { value: "slide-down", label: "Transition: slide down" },
                  { value: "zoom", label: "Transition: zoom" },
                  { value: "reveal", label: "Transition: reveal" },
                ]}
                onChange={(v) => {
                  onChange({
                    interaction: {
                      event: it.event,
                      action: "navigate",
                      target: it.target,
                      ...(v ? { transition: v } : {}),
                    },
                  } as Partial<DesignShape>);
                }}
              />
            </>
          ) : it.action === "open" ? (
            <>
              <Dropdown
                value={it.target}
                options={[
                  { value: "", label: "Overlay frame…" },
                  ...pageShapes.map((sh) => ({
                    value: sh.id,
                    label: `${sh.name || sh.type}${sh.hidden ? " (hidden)" : ""}`,
                    title: "Frame shown as overlay on top of the screen (hidden frames work — designed then hidden in canvas)",
                  })),
                ]}
                onChange={(v) => {
                  if (!v) return;
                  onChange({
                    interaction: {
                      event: it.event,
                      action: "open",
                      target: v,
                      style: it.style,
                      ...(it.transition ? { transition: it.transition } : {}),
                    },
                  } as Partial<DesignShape>);
                }}
              />
              <Dropdown
                value={it.style ?? "sheet"}
                options={[
                  { value: "sheet", label: "Style: sheet (slide up)" },
                  { value: "modal", label: "Style: modal (zoom center)" },
                  { value: "popover", label: "Style: popover (fade)" },
                ]}
                onChange={(v) => {
                  onChange({
                    interaction: {
                      event: it.event,
                      action: "open",
                      target: it.target,
                      style: v as "sheet" | "modal" | "popover",
                      ...(it.transition ? { transition: it.transition } : {}),
                    },
                  } as Partial<DesignShape>);
                }}
              />
            </>
          ) : (
            <Dropdown
              value={it.target}
              options={[
                { value: "", label: "Target shape…" },
                ...pageShapes.map((sh) => ({
                  value: sh.id,
                  label: `${sh.name || sh.type}${sh.hidden ? " (hidden)" : ""}`,
                  title: "Shape to show/hide on trigger (author it hidden for dropdowns)",
                })),
              ]}
              onChange={(v) => {
                if (!v) return;
                onChange({
                  interaction: {
                    event: it.event,
                    action: "toggle",
                    target: v,
                  },
                } as Partial<DesignShape>);
              }}
            />
          )
        ) : null}
      </div>
    </div>
  );
}

