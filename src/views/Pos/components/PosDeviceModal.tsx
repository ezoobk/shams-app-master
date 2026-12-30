import React from "react";
import { Button } from "../../../components/ui/Button";
import { Field, Select } from "../../../components/ui/Field";
import { Modal } from "../../../components/ui/Modal";
import { WarehouseField } from "../../Inventory/WarehouseField";
import type { PosSaleState } from "../hooks/usePosSale";
import type { PosDeviceSettings } from "../posDevice";

/** What this device does differently from the layout: the counter screen and a phone rarely match. */
export const PosDeviceModal: React.FC<{
  pos: PosSaleState;
  onClose: () => void;
}> = ({ pos, onClose }) => (
  <Modal
    isOpen
    onClose={onClose}
    size="sm"
    title="إعدادات هذا الجهاز"
    description="تُحفظ في هذا المتصفح فقط، ولا تغيّر اللوحة لغيرك."
    footer={<Button onClick={onClose}>تم</Button>}
  >
    <div className="space-y-4">
      <Field label="حجم الأزرار">
        {({ id }) => (
          <Select
            id={id}
            value={pos.device.buttonSize}
            onChange={(e) =>
              pos.setDevice({
                ...pos.device,
                buttonSize: e.target.value as PosDeviceSettings["buttonSize"],
              })
            }
          >
            <option value="">حسب اللوحة</option>
            <option value="sm">صغير</option>
            <option value="md">متوسط</option>
            <option value="lg">كبير</option>
          </Select>
        )}
      </Field>
      <Field label="مقاس الإيصال">
        {({ id }) => (
          <Select
            id={id}
            value={pos.device.receiptFormat}
            onChange={(e) =>
              pos.setDevice({
                ...pos.device,
                receiptFormat: e.target
                  .value as PosDeviceSettings["receiptFormat"],
              })
            }
          >
            <option value="">حسب اللوحة</option>
            <option value="thermal_80mm">حراري 80 مم</option>
            <option value="a4">A4</option>
          </Select>
        )}
      </Field>
      <WarehouseField
        label="البيع من مخزن"
        hint="المواد المباعة على هذا الجهاز تُخصم منه."
        value={pos.warehouseId}
        onChange={(warehouseId) => pos.setDevice({ ...pos.device, warehouseId })}
      />
    </div>
  </Modal>
);
