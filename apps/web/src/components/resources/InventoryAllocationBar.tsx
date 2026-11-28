"use client";

import React from "react";

interface InventoryAllocationBarProps {
  totalQuantity: number;
  availableQuantity: number;
  checkedOutQuantity: number;
  maintenanceQuantity: number;
  showLabels?: boolean;
}

export function InventoryAllocationBar({
  totalQuantity,
  availableQuantity,
  checkedOutQuantity,
  maintenanceQuantity,
  showLabels = false,
}: InventoryAllocationBarProps) {
  if (totalQuantity <= 0) {
    return (
      <div className="w-full">
        <div className="h-2 w-full bg-[#F0F3F5] rounded-full" />
        {showLabels && <div className="text-[11px] text-[#627080] mt-1">0 units total</div>}
      </div>
    );
  }

  const safeAvailable = Math.max(0, availableQuantity);
  const safeCheckedOut = Math.max(0, checkedOutQuantity);
  const safeMaintenance = Math.max(0, maintenanceQuantity);

  const availPct = Math.min(100, (safeAvailable / totalQuantity) * 100);
  const outPct = Math.min(100 - availPct, (safeCheckedOut / totalQuantity) * 100);
  const maintPct = Math.min(100 - availPct - outPct, (safeMaintenance / totalQuantity) * 100);

  return (
    <div className="w-full">
      <div className="h-2 w-full bg-[#F0F3F5] rounded-full overflow-hidden flex">
        {availPct > 0 && (
          <div
            className="h-full bg-[#1B6E4A] transition-all duration-300"
            style={{ width: `${availPct}%` }}
            title={`Available: ${safeAvailable}`}
          />
        )}
        {outPct > 0 && (
          <div
            className="h-full bg-[#9A680C] transition-all duration-300"
            style={{ width: `${outPct}%` }}
            title={`Checked Out: ${safeCheckedOut}`}
          />
        )}
        {maintPct > 0 && (
          <div
            className="h-full bg-[#E05828] transition-all duration-300"
            style={{ width: `${maintPct}%` }}
            title={`Maintenance: ${safeMaintenance}`}
          />
        )}
      </div>

      {showLabels && (
        <div className="flex items-center justify-between text-[11px] text-[#627080] mt-1.5 flex-wrap gap-x-2">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#1B6E4A]" />
            {safeAvailable} Available
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#9A680C]" />
            {safeCheckedOut} Checked Out
          </span>
          {safeMaintenance > 0 && (
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#E05828]" />
              {safeMaintenance} Maint
            </span>
          )}
          <span className="font-medium text-[#202A35]">
            Total: {totalQuantity}
          </span>
        </div>
      )}
    </div>
  );
}
