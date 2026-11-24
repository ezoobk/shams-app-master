import { useState } from 'react';
import type { WorkOrder, PrintData } from '../../../types';
import type { WorkOrderPrintPromptData } from '../types';
import type { AttachmentItem } from '../../../components/ui/AttachmentsGalleryModal';
import { getWoAttachments } from '../utils/workOrderHelpers';
import { getWorkOrder } from '../../../api/client';

export interface UseWorkOrderPrintProps {
  setPrintData: (data: PrintData | null) => void;
}

export function useWorkOrderPrint({ setPrintData }: UseWorkOrderPrintProps) {
  const [galleryImages, setGalleryImages] = useState<AttachmentItem[]>([]);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [galleryTitle, setGalleryTitle] = useState('معاينة المرفقات');
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [woPrintPrompt, setWoPrintPrompt] = useState<WorkOrderPrintPromptData | null>(null);

  const openGallery = async (
    images: Array<{ name?: string; type?: string; data?: string; hasData?: boolean }>,
    startIndex = 0,
    title = 'معاينة المرفقات',
    woId?: string
  ) => {
    if (!images || images.length === 0) return;
    let finalImages = images;
    if (images.some((a) => a && a.hasData && !a.data) && woId) {
      try {
        const res = await getWorkOrder(woId);
        if (res.success && res.data) {
          const fullWo = res.data;
          const fullItem = (fullWo.items || []).find(
            (it: { attachments?: unknown[] }) => it.attachments && it.attachments.length > 0
          );
          if (fullItem && fullItem.attachments) {
            finalImages = fullItem.attachments;
          }
        }
      } catch (e) {
        console.error(e);
      }
    }
    const validImages: AttachmentItem[] = finalImages
      .filter((a): a is { name?: string; type?: string; data: string } => Boolean(a && a.data))
      .map((a) => ({ name: a.name, type: a.type, data: a.data }));
    setGalleryImages(validImages);
    setGalleryIndex(startIndex);
    setGalleryTitle(title);
    setIsGalleryOpen(true);
  };

  const closeGallery = () => setIsGalleryOpen(false);

  const handlePrintWorkOrder = async (wo: WorkOrder) => {
    let targetWo = wo;
    let attachments = getWoAttachments(wo);
    if (attachments.some((a) => a && a.hasData && !a.data)) {
      try {
        const res = await getWorkOrder(wo.id);
        if (res.success && res.data) {
          targetWo = res.data;
          attachments = getWoAttachments(targetWo);
        }
      } catch (e) {
        console.error(e);
      }
    }
    if (attachments.length > 0) {
      setWoPrintPrompt({ wo: targetWo, attachments });
    } else {
      setPrintData({ type: 'WORK_ORDER', data: targetWo });
    }
  };

  return {
    galleryImages,
    galleryIndex,
    galleryTitle,
    isGalleryOpen,
    woPrintPrompt,
    setGalleryIndex,
    setWoPrintPrompt,
    openGallery,
    closeGallery,
    handlePrintWorkOrder,
  };
}
