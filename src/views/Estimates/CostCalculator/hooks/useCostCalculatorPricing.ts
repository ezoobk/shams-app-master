import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { apiCalculateEstimatePricing } from '../../../../api/client';
import type {
  EditableEstimateItem,
  EstimateCalculatorDraft,
  EstimateMaterial,
  MasterMaterial,
} from '../../../../types';
import type { PendingPriceUpdateState, PriceChangeEntry } from '../types';
import {
  findMasterMaterialMatch,
  isPriceOutdated,
  pricingRequest,
  savedPriceBasis,
  shownPercentage,
  type PricingBasis,
} from '../utils/costCalculatorMath';
import { isCompositeKind } from '../../../../config/compositeMaterials';

export interface UseCostCalculatorPricingParams {
  editingEstimate: EditableEstimateItem | null;
  initialDraft: EstimateCalculatorDraft | null;
  isSameEstimate: boolean;
  materials: EstimateMaterial[];
  masterMaterials: MasterMaterial[];
  setMaterials: React.Dispatch<React.SetStateAction<EstimateMaterial[]>>;
  setMasterMaterials: React.Dispatch<React.SetStateAction<MasterMaterial[]>>;
  setPriceModal: React.Dispatch<React.SetStateAction<{ matId: number | string; price: number | string } | null>>;
  calculatorDraftRef: React.MutableRefObject<EstimateCalculatorDraft | null>;
}

export function useCostCalculatorPricing({
  editingEstimate,
  initialDraft,
  isSameEstimate,
  materials,
  masterMaterials,
  setMaterials,
  setMasterMaterials,
  setPriceModal,
  calculatorDraftRef,
}: UseCostCalculatorPricingParams) {
  // An opened estimate keeps its saved price until the user changes the percentage, the price or the costs.
  const [initialBasis] = useState<PricingBasis>(() => {
    if (initialDraft && isSameEstimate) {
      return initialDraft.pricingBasis ?? { driver: 'profitPercentage', exactPercentage: null };
    }
    return savedPriceBasis(materials, editingEstimate?.sellPrice);
  });
  const pricingBasisRef = useRef<PricingBasis>(initialBasis);

  const [sellPrice, setSellPrice] = useState<number | string>(() => {
    if (initialDraft && isSameEstimate) return initialDraft.sellPrice;
    if (editingEstimate && editingEstimate.sellPrice !== undefined) return editingEstimate.sellPrice;
    return '';
  });

  const [profitPercentage, setProfitPercentage] = useState<number | string>(() => {
    if (initialDraft && isSameEstimate) return initialDraft.profitPercentage;
    if (editingEstimate && initialBasis.exactPercentage !== null) {
      return shownPercentage(editingEstimate.profitPercentage, initialBasis.exactPercentage);
    }
    if (editingEstimate && editingEstimate.profitPercentage !== undefined) {
      return editingEstimate.profitPercentage;
    }
    return editingEstimate ? '' : 30;
  });

  const [totalCost, setTotalCost] = useState<number>(() =>
    editingEstimate && typeof editingEstimate.totalCost === 'number' ? editingEstimate.totalCost : 0
  );
  const [profit, setProfit] = useState<number>(() =>
    editingEstimate && typeof editingEstimate.profit === 'number' ? editingEstimate.profit : 0
  );
  const [isCalculatingEstimate, setIsCalculatingEstimate] = useState<boolean>(false);
  const [pendingPriceUpdate, setPendingPriceUpdate] = useState<PendingPriceUpdateState | null>(null);

  const hasCheckedInitialPricesRef = useRef(false);

  // Check for updated master prices once when an existing estimate is first opened
  useEffect(() => {
    if (hasCheckedInitialPricesRef.current) return;
    hasCheckedInitialPricesRef.current = true;
    if (editingEstimate && !isSameEstimate) {
      const outdatedMaterials: PriceChangeEntry[] = [];
      materials.forEach((mat, idx) => {
        if (!mat.name) return;
        const masterMat = findMasterMaterialMatch(mat, masterMaterials);
        // An average moves a little with every purchase, and estimates from before stock used the card's price.
        if (masterMat && isPriceOutdated(Number(mat.price) || 0, masterMat)) {
          outdatedMaterials.push({
            idx,
            matId: mat.id,
            masterId: masterMat.id,
            name: mat.name,
            oldPrice: Number(mat.price) || 0,
            newPrice: Number(masterMat.defaultPrice) || 0,
            action: 'accept',
            modifiedPrice: Number(masterMat.defaultPrice) || 0,
          });
        }
      });
      if (outdatedMaterials.length > 0) {
        setPendingPriceUpdate({ changedMaterials: outdatedMaterials });
      }
    }
  }, [editingEstimate, isSameEstimate, materials, masterMaterials]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setIsCalculatingEstimate(true);
      const mappedMats = (materials || []).map((mat) => ({
        price: Number(mat.price) || 0,
        qty: Number(mat.qty) || 0,
        itemName: mat.itemName,
        name: mat.name,
        unit: mat.unit,
        worksOf: mat.worksOf,
      }));

      const { driver } = pricingBasisRef.current;
      const payload = {
        materials: mappedMats,
        ...pricingRequest(pricingBasisRef.current, sellPrice, profitPercentage),
      };

      apiCalculateEstimatePricing(payload, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted && res.success && res.data) {
            setTotalCost(res.data.totalCost);
            setProfit(res.data.profit);
            if (driver === 'profitPercentage') {
              if (
                (res.data.totalCost > 0 || sellPrice !== '') &&
                (Math.abs((Number(sellPrice) || 0) - res.data.sellPrice) > 0.0005 || sellPrice === '')
              ) {
                setSellPrice(String(res.data.sellPrice));
              }
            } else {
              const nextPct = String(res.data.profitPercentage);
              if (
                Math.abs((Number(profitPercentage) || 0) - res.data.profitPercentage) > 0.005 ||
                profitPercentage === ''
              ) {
                setProfitPercentage(nextPct);
              }
            }
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsCalculatingEstimate(false);
          }
        });
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [materials, profitPercentage, sellPrice]);

  const handlePercentageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    pricingBasisRef.current = { driver: 'profitPercentage', exactPercentage: null };
    setProfitPercentage(e.target.value);
  };

  /** Profit % set from outside the footer (e.g. copied from a previous estimate). */
  const setProfitPercentageValue = (value: number | string, exactPercentage: number | null = null) => {
    pricingBasisRef.current = { driver: 'profitPercentage', exactPercentage };
    setProfitPercentage(value);
  };

  const handleSellPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    pricingBasisRef.current = { driver: 'sellPrice', exactPercentage: null };
    setSellPrice(e.target.value);
  };

  const applyPriceUpdates = (resolvedChanges: PriceChangeEntry[]) => {
    setMaterials((prev) => {
      const finalMaterials = prev.map((m) => ({ ...m }));
      resolvedChanges.forEach((change) => {
        const matIndex = finalMaterials.findIndex((m) => m.id === change.matId);
        if (matIndex !== -1) {
          if (change.action === 'accept') {
            finalMaterials[matIndex].price = change.newPrice;
          } else if (change.action === 'modify') {
            finalMaterials[matIndex].price = change.modifiedPrice;
          }
        }
      });
      return finalMaterials;
    });
    setPendingPriceUpdate(null);
  };

  const savePriceLocal = (matId: number | string, price: number | string) => {
    const updated = materials.map((m) => (m.id === matId ? { ...m, price: Number(price) } : m));
    if (calculatorDraftRef.current) calculatorDraftRef.current.materials = updated;
    setMaterials(updated);
    setPriceModal(null);
  };

  const savePriceMaster = (matId: number | string, price: number | string) => {
    const mat = materials.find((m) => m.id === matId);
    if (!mat) return;
    const masterMat = findMasterMaterialMatch(mat, masterMaterials);
    if (masterMat && (isCompositeKind(masterMat.kind) || masterMat.cardPrice !== undefined)) {
      // Kit prices are rolled up and stocked materials cost their average; keep the override on this estimate only.
      savePriceLocal(matId, price);
      return;
    }
    const newPrice = Number(price);
    const targetMaster: MasterMaterial = masterMat || {
      id: Date.now().toString(),
      name: mat.fullName || mat.name,
      shortName: mat.name,
      defaultPrice: newPrice,
      unit: mat.unit || 'قطعة',
      worksOfIds: mat.worksOf ? [mat.worksOf] : [],
    };
    const updated = materials.map((m) =>
      m.id === mat.id ? { ...m, price: newPrice, masterId: targetMaster.id } : m
    );
    if (calculatorDraftRef.current) calculatorDraftRef.current.materials = updated;
    setMaterials(updated);

    const cleanTargetId = String(targetMaster.id).replace(/\.0$/, '').trim();
    const existsInMaster = masterMaterials.some(
      (mm) => String(mm.id).replace(/\.0$/, '').trim() === cleanTargetId
    );
    if (existsInMaster) {
      setMasterMaterials((prev) =>
        prev.map((mm) =>
          String(mm.id).replace(/\.0$/, '').trim() === cleanTargetId
            ? { ...mm, defaultPrice: newPrice }
            : mm
        )
      );
    } else {
      setMasterMaterials((prev) => [...prev, targetMaster]);
    }
    setPriceModal(null);
  };

  return {
    sellPrice,
    profitPercentage,
    totalCost,
    profit,
    isCalculatingEstimate,
    pendingPriceUpdate,
    setPendingPriceUpdate,
    pricingBasisRef,
    handlePercentageChange,
    setProfitPercentageValue,
    handleSellPriceChange,
    applyPriceUpdates,
    savePriceLocal,
    savePriceMaster,
  };
}
