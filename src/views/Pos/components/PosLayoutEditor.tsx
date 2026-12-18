import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  GripVertical,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "../../../components/ui/Badge";
import { Button, IconButton } from "../../../components/ui/Button";
import { Field, Input, Select } from "../../../components/ui/Field";
import {
  draftLayout,
  moveButtonToPage,
  moveItem,
  newBoardId,
  putButton,
  removeButton,
  reorderButton,
  withoutLayout,
  withSavedLayout,
} from "../../../config/posBoards";
import {
  normalizePosSettings,
  type PosButton,
  type PosLayout,
  type PosPage,
} from "../../../config/posSale";
import { useAuth } from "../../../context/AuthContext";
import { useConfirm } from "../../../context/ConfirmContext";
import { useToast } from "../../../context/ToastContext";
import type { PosSaleState } from "../hooks/usePosSale";
import { useTileDrag } from "../hooks/useTileDrag";
import { boardGridStyle, tileClass, tileColorStyle } from "../posTile";
import { PosButtonEditor } from "./PosButtonEditor";
import { PosSettingsForm } from "./PosSettingsForm";

const KIND_LABEL: Record<PosButton["kind"], string> = {
  material: "مادة",
  fixed: "بند ثابت",
  product: "منتج جاهز",
  custom: "بند حر",
};

/**
 * Arranging the board on the sale screen itself: pages and buttons by drag and drop (or by the button's
 * own "earlier / later", for touch and keyboard), several layouts, and each layout's settings.
 */
export const PosLayoutEditor: React.FC<{
  pos: PosSaleState;
  onClose: () => void;
}> = ({ pos, onClose }) => {
  const { users } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [draft, setDraft] = useState<PosLayout>(
    () => pos.layout ?? draftLayout("اللوحة الرئيسية", pos.suggestedPages),
  );
  const [dirty, setDirty] = useState(!pos.layout);
  const [pageId, setPageId] = useState(draft.pages[0]?.id ?? "");
  const [editing, setEditing] = useState<{
    button: PosButton;
    isNew: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const isSaved = pos.layouts.some((l) => l.id === draft.id);
  const settings = normalizePosSettings(draft.settings);
  const page = draft.pages.find((p) => p.id === pageId) ?? draft.pages[0];
  const pageIndex = draft.pages.findIndex((p) => p.id === page?.id);

  const change = (patch: Partial<PosLayout>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };
  const setPages = (pages: PosPage[]) => change({ pages });

  const open = (layout: PosLayout, isDirty: boolean) => {
    setDraft(layout);
    setDirty(isDirty);
    setPageId(layout.pages[0]?.id ?? "");
  };
  const mayLeave = async () =>
    !dirty ||
    (await confirm({
      title: "تعديلات غير محفوظة",
      message: `لم تُحفظ تعديلات «${draft.name}». هل تريد تركها؟`,
      confirmLabel: "ترك التعديلات",
    }));

  const save = async () => {
    if (!draft.name.trim()) {
      toast.error("اكتب اسم اللوحة.");
      return;
    }
    setSaving(true);
    const next = withSavedLayout(pos.layouts, {
      ...draft,
      settings: normalizePosSettings(draft.settings),
    });
    const res = await pos.setLayouts(next, { optimistic: false });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error || "تعذر حفظ اللوحة.");
      return;
    }
    setDraft(next.find((l) => l.id === draft.id) ?? draft);
    setDirty(false);
    toast.success("تم حفظ اللوحة.");
  };

  const removeLayout = async () => {
    const ok = await confirm({
      title: "حذف اللوحة",
      message: `سيتم حذف «${draft.name}» وإعداداتها. الفواتير لا تتأثر.`,
      confirmLabel: "حذف",
      variant: "danger",
    });
    if (!ok) return;
    const next = withoutLayout(pos.layouts, draft.id);
    const res = await pos.setLayouts(next, { optimistic: false });
    if (!res.success) {
      toast.error(res.error || "تعذر حذف اللوحة.");
      return;
    }
    toast.success("تم حذف اللوحة.");
    if (next[0]) open(next[0], false);
    else onClose();
  };

  const addPage = () => {
    const p: PosPage = {
      id: newBoardId("pg"),
      name: `صفحة ${draft.pages.length + 1}`,
      buttons: [],
    };
    setPages([...draft.pages, p]);
    setPageId(p.id);
  };
  const deletePage = async () => {
    if (!page || draft.pages.length < 2) return;
    if (
      page.buttons.length > 0 &&
      !(await confirm({
        title: "حذف الصفحة",
        message: `سيتم حذف صفحة «${page.name}» وأزرارها (${page.buttons.length}).`,
        confirmLabel: "حذف",
        variant: "danger",
      }))
    )
      return;
    const rest = draft.pages.filter((p) => p.id !== page.id);
    setPages(rest);
    setPageId(rest[Math.max(0, pageIndex - 1)].id);
  };

  const { dragId, over, start, wasDrag } = useTileDrag((id, target) =>
    setPages(
      target.type === "page"
        ? moveButtonToPage(draft.pages, id, target.id)
        : reorderButton(draft.pages, id, target.id),
    ),
  );
  const toggleUser = (id: string, on: boolean) => {
    const current = (draft.assignedUserIds ?? []).map(String);
    change({
      assignedUserIds: on ? [...current, id] : current.filter((x) => x !== id),
    });
  };
  // The only default cannot be unticked here: another layout is made the default instead.
  const lockedDefault =
    pos.layouts.length === 0 ||
    pos.layouts.some((l) => l.id === draft.id && l.isDefault);
  const panel =
    "bg-surface-card border border-border-subtle rounded-card shadow-card p-4";

  return (
    <div className="space-y-3">
      <div className={`${panel} flex flex-wrap items-end gap-3`}>
        {pos.layouts.length > 0 && (
          <Field label="اللوحة" className="min-w-[11rem]">
            {({ id }) => (
              <Select
                id={id}
                value={draft.id}
                onChange={async (e) => {
                  const next = pos.layouts.find((l) => l.id === e.target.value);
                  if (next && (await mayLeave())) open(next, false);
                }}
              >
                {!isSaved && <option value={draft.id}>لوحة جديدة</option>}
                {pos.layouts.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                    {l.isDefault ? " (الافتراضية)" : ""}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="اسم اللوحة" className="min-w-[11rem] flex-1 max-w-xs">
          {({ id }) => (
            <Input
              id={id}
              maxLength={80}
              value={draft.name}
              onChange={(e) => change({ name: e.target.value })}
            />
          )}
        </Field>
        {isSaved && (
          <>
            <Button
              variant="secondary"
              icon={Plus}
              onClick={async () => {
                if (await mayLeave())
                  open(draftLayout("لوحة جديدة", pos.suggestedPages), true);
              }}
            >
              لوحة جديدة
            </Button>
            <IconButton
              icon={Copy}
              label="نسخ اللوحة"
              variant="secondary"
              onClick={() =>
                open(
                  draftLayout(
                    `نسخة من ${draft.name}`,
                    draft.pages,
                    draft.settings,
                  ),
                  true,
                )
              }
            />
            <IconButton
              icon={Trash2}
              label="حذف اللوحة"
              variant="secondary"
              onClick={() => void removeLayout()}
            />
          </>
        )}
        <div className="flex flex-wrap items-center gap-2 ms-auto">
          {dirty && <Badge tone="warning">غير محفوظ</Badge>}
          <Button
            variant="secondary"
            icon={X}
            onClick={async () => {
              if (await mayLeave()) onClose();
            }}
          >
            إنهاء التنسيق
          </Button>
          <Button
            icon={Save}
            loading={saving}
            disabled={!dirty}
            onClick={() => void save()}
          >
            حفظ اللوحة
          </Button>
        </div>
      </div>

      <div className="@container">
        <div className="grid gap-4 items-start @min-[760px]:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
          <div className={`${panel} space-y-3 min-w-0`}>
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="صفحات الأزرار"
            >
              {draft.pages.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={p.id === page?.id}
                  onClick={() => setPageId(p.id)}
                  data-drop-page={p.id}
                  className={`px-3 py-1.5 rounded-full text-sm font-semibold border transition-colors ${
                    p.id === page?.id
                      ? "bg-brand-primary text-white border-brand-primary"
                      : `bg-surface-card text-ink border-border-subtle hover:border-brand-primary ${dragId ? "border-dashed" : ""}`
                  } ${over?.type === "page" && over.id === p.id && p.id !== page?.id ? "outline-2 outline-offset-2 outline-brand-primary" : ""}`}
                >
                  {p.name || "—"}
                </button>
              ))}
              <Button size="sm" variant="ghost" icon={Plus} onClick={addPage}>
                صفحة
              </Button>
            </div>

            {page && (
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="w-44">
                  <Input
                    aria-label="اسم الصفحة"
                    maxLength={40}
                    value={page.name}
                    onChange={(e) =>
                      setPages(
                        draft.pages.map((p) =>
                          p.id === page.id ? { ...p, name: e.target.value } : p,
                        ),
                      )
                    }
                  />
                </div>
                <IconButton
                  icon={ArrowRight}
                  label="تقديم الصفحة"
                  size="sm"
                  disabled={pageIndex <= 0}
                  onClick={() =>
                    setPages(moveItem(draft.pages, pageIndex, pageIndex - 1))
                  }
                />
                <IconButton
                  icon={ArrowLeft}
                  label="تأخير الصفحة"
                  size="sm"
                  disabled={pageIndex >= draft.pages.length - 1}
                  onClick={() =>
                    setPages(moveItem(draft.pages, pageIndex, pageIndex + 1))
                  }
                />
                <IconButton
                  icon={Trash2}
                  label="حذف الصفحة"
                  size="sm"
                  disabled={draft.pages.length < 2}
                  onClick={() => void deletePage()}
                />
              </div>
            )}

            <p className="text-xs text-ink-muted">
              اسحب الزر إلى مكانه أو إلى اسم صفحة أخرى (باللمس: من النقاط)، واضغطه لتعديله.
            </p>

            <div
              className="grid gap-2"
              style={boardGridStyle(settings.buttonSize, settings.columns)}
            >
              {(page?.buttons ?? []).map((b) => {
                const missing =
                  b.kind === "material" &&
                  !pos.materials.some((m) => String(m.id) === String(b.refId));
                return (
                  <button
                    key={b.id}
                    type="button"
                    data-drop-button={b.id}
                    onPointerDown={(e) => start(e, b.id)}
                    onClick={() => {
                      if (!wasDrag()) setEditing({ button: b, isNew: false });
                    }}
                    style={tileColorStyle(b.color)}
                    className={`${tileClass(settings.buttonSize)} cursor-grab select-none ${
                      dragId === b.id ? "opacity-40" : ""
                    } ${over?.id === b.id && dragId !== b.id ? "outline-2 outline-brand-primary" : ""}`}
                  >
                    <span className="flex items-start gap-1 line-clamp-2">
                      <span data-grip className="shrink-0 touch-none -m-1.5 p-1.5">
                        <GripVertical
                          className="w-4 h-4 text-ink-muted"
                          aria-hidden="true"
                        />
                      </span>
                      {b.label}
                    </span>
                    <span
                      className={`text-xs ${missing ? "text-danger-ink" : "text-ink-muted"}`}
                    >
                      {missing ? "المادة محذوفة" : KIND_LABEL[b.kind]}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  setEditing({
                    button: {
                      id: newBoardId("b"),
                      kind: pos.materials.length > 0 ? "material" : "fixed",
                      label: "",
                    },
                    isNew: true,
                  })
                }
                className={`${tileClass(settings.buttonSize)} border-dashed items-center text-brand-ink`}
              >
                <Plus className="w-5 h-5" aria-hidden="true" />
                زر جديد
              </button>
            </div>
          </div>

          <div className={`${panel} space-y-5`}>
            <section className="space-y-2" aria-label="لمن هذه اللوحة">
              <h3 className="font-bold text-ink text-sm">لمن هذه اللوحة</h3>
              <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-brand-primary"
                  checked={Boolean(draft.isDefault) || lockedDefault}
                  disabled={lockedDefault}
                  onChange={(e) => change({ isDefault: e.target.checked })}
                />
                اللوحة الافتراضية لكل المستخدمين
              </label>
              {users.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs text-ink-muted">
                    أو خصّصها لمستخدمين بعينهم:
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 max-h-32 overflow-y-auto">
                    {users.map((u) => (
                      <label
                        key={u.id}
                        className="flex items-center gap-1.5 text-sm text-ink cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          className="w-4 h-4 accent-brand-primary"
                          checked={(draft.assignedUserIds ?? [])
                            .map(String)
                            .includes(String(u.id))}
                          onChange={(e) =>
                            toggleUser(String(u.id), e.target.checked)
                          }
                        />
                        {u.displayName || u.username}
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </section>
            <PosSettingsForm
              settings={settings}
              onChange={(patch) =>
                change({ settings: { ...settings, ...patch } })
              }
            />
          </div>
        </div>
      </div>

      {editing && page && (
        <PosButtonEditor
          key={editing.button.id}
          button={editing.button}
          isNew={editing.isNew}
          pages={draft.pages}
          pageId={page.id}
          materials={pos.materials}
          onSave={(b, target) => {
            setPages(
              moveButtonToPage(
                putButton(draft.pages, page.id, b),
                b.id,
                target,
              ),
            );
            setEditing(null);
          }}
          onMove={(step) => {
            const from = page.buttons.findIndex(
              (b) => b.id === editing.button.id,
            );
            setPages(
              draft.pages.map((p) =>
                p.id === page.id
                  ? { ...p, buttons: moveItem(p.buttons, from, from + step) }
                  : p,
              ),
            );
          }}
          onDelete={() => {
            setPages(removeButton(draft.pages, editing.button.id));
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};
