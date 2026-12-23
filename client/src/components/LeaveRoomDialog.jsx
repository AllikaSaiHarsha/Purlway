import { ConfirmDialog } from './Dialog.jsx';

export default function LeaveRoomDialog({ room, onCancel, onConfirm }) {
  return (
    <ConfirmDialog
      title={`Leave #${room}?`}
      action="Leave room"
      pending="Leaving…"
      onCancel={onCancel}
      onConfirm={onConfirm}
    >
      Your messages will stay in the room. To rejoin a locked room, you’ll need the password or an invitation from the admin.
    </ConfirmDialog>
  );
}
