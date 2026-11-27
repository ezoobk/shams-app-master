import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import type { LetterBlock, LetterBlockContent } from '../../../types';
import type { LetterFormState } from '../types';
import { createLetterBlock } from '../utils/lettersHelpers';

interface UseLetterBlockEditorParams {
  blocks: LetterBlock[];
  setLetterForm: React.Dispatch<React.SetStateAction<LetterFormState>>;
}

/** Manages rich content blocks, focus restoration, and keyboard navigation for the add-block menu. */
export function useLetterBlockEditor({ blocks, setLetterForm }: UseLetterBlockEditorParams) {
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [focusBlockId, setFocusBlockId] = useState<string | null>(null);
  const addMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusBlockId) return;
    const el = document.getElementById(`block-${focusBlockId}`);
    if (el) {
      el.focus();
      setFocusBlockId(null);
    }
  }, [focusBlockId, blocks]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(event.target as Node)) {
        setShowAddMenu(false);
      }
    };
    if (showAddMenu) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showAddMenu]);

  const handleAddMenuKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!showAddMenu) return;
      const buttons = addMenuRef.current?.querySelectorAll<HTMLButtonElement>('button.add-opt');
      if (!buttons || buttons.length === 0) return;
      const buttonArr = Array.from(buttons);
      const currentIndex = buttonArr.findIndex((b) => b === document.activeElement);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = currentIndex < buttonArr.length - 1 ? currentIndex + 1 : 0;
        buttonArr[next].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = currentIndex > 0 ? currentIndex - 1 : buttonArr.length - 1;
        buttonArr[prev].focus();
      } else if (e.key === 'Escape') {
        setShowAddMenu(false);
        const mainBtn = addMenuRef.current?.querySelector<HTMLButtonElement>('button.add-main');
        if (mainBtn) mainBtn.focus();
      }
    },
    [showAddMenu],
  );

  const addBlock = useCallback(
    (type: LetterBlock['type']) => {
      const newBlock = createLetterBlock(type);
      setLetterForm((prev) => ({ ...prev, blocks: [...prev.blocks, newBlock] }));
      setFocusBlockId(newBlock.id);
    },
    [setLetterForm],
  );

  const updateBlock = useCallback(
    (id: string, content: LetterBlockContent) => {
      setLetterForm((prev) => ({
        ...prev,
        blocks: prev.blocks.map((b) => (b.id === id ? { ...b, content } : b)),
      }));
    },
    [setLetterForm],
  );

  const removeBlock = useCallback(
    (id: string) => {
      setLetterForm((prev) => ({
        ...prev,
        blocks: prev.blocks.filter((b) => b.id !== id),
      }));
    },
    [setLetterForm],
  );

  const moveBlock = useCallback(
    (index: number, dir: 'up' | 'down') => {
      setLetterForm((prev) => {
        const nextBlocks = [...prev.blocks];
        if (dir === 'up' && index > 0) {
          [nextBlocks[index - 1], nextBlocks[index]] = [nextBlocks[index], nextBlocks[index - 1]];
        } else if (dir === 'down' && index < nextBlocks.length - 1) {
          [nextBlocks[index], nextBlocks[index + 1]] = [nextBlocks[index + 1], nextBlocks[index]];
        }
        return { ...prev, blocks: nextBlocks };
      });
    },
    [setLetterForm],
  );

  return {
    showAddMenu,
    setShowAddMenu,
    addMenuRef,
    handleAddMenuKeyDown,
    addBlock,
    updateBlock,
    removeBlock,
    moveBlock,
  };
}
