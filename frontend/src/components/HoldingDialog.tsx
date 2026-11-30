import { Dialog, DialogContent, DialogTitle } from "@mui/material";
import type { Holding, HoldingInput } from "../types/holding";
import HoldingForm from "./HoldingForm";

interface HoldingDialogProps {
  open: boolean;
  holding: Holding | null;
  existingHoldings: Holding[];
  onAdd: (holding: HoldingInput) => Promise<void>;
  onUpdate: (holding: Holding) => Promise<void>;
  onEditDuplicate: (holding: Holding) => void;
  onClose: () => void;
}

const HoldingDialog = ({
  open,
  holding,
  existingHoldings,
  onAdd,
  onUpdate,
  onEditDuplicate,
  onClose,
}: HoldingDialogProps) => (
  <Dialog
    open={open}
    onClose={onClose}
    fullWidth
    maxWidth="sm"
    aria-labelledby="holding-dialog-title"
  >
    <DialogTitle id="holding-dialog-title">
      {holding ? "Edit holding" : "Add holding"}
    </DialogTitle>
    <DialogContent sx={{ p: 0 }}>
      <HoldingForm
        holding={holding}
        existingHoldings={existingHoldings}
        onAdd={async (newHolding) => {
          await onAdd(newHolding);
          onClose();
        }}
        onUpdate={async (updatedHolding) => {
          await onUpdate(updatedHolding);
          onClose();
        }}
        onEditDuplicate={onEditDuplicate}
        onCancel={onClose}
      />
    </DialogContent>
  </Dialog>
);

export default HoldingDialog;
