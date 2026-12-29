"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifyPegawaiPush } from "@/lib/push-client";
import { useActivityStore } from "@/stores/activity.store";
import { useNotificationStore } from "@/stores/notification.store";
import { approvalService } from "./approval.service";
import type { ApprovalDecision } from "./approval.schema";
import { useApprovalStore } from "./approval.store";
import { useNotaDinasStore } from "@/modules/nota-dinas/nota-dinas.store";
import { useSptStore } from "@/modules/spt/spt.store";
import type { UserRole } from "@/stores/auth.store";
import { useAuth } from "@/hooks/useAuth";

const KEY = ["approval"] as const;
export function useApproval() {
  const queryClient = useQueryClient();
  const store = useApprovalStore();
  const { user } = useAuth();
  const pending = useQuery({
    queryKey: [...KEY, "pending", user?.pegawaiId, user?.role],
    queryFn: () => approvalService.listPending(user!),
    enabled: Boolean(user),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  const history = useQuery({
    queryKey: [...KEY, "history"],
    queryFn: () => approvalService.listHistory(),
  });
  const decision = useMutation({
    mutationFn: (input: ApprovalDecision) => {
      if (!user) throw new Error("Sesi pengguna tidak ditemukan.");
      return approvalService.decide(input, user);
    },
    onSuccess: async (item) => {
      const targetNota =
        item.documentType === "Nota Dinas"
          ? useNotaDinasStore.getState().items.find((n) => n.id === item.documentId)
          : undefined;
      const targetSpt =
        item.documentType === "SPT"
          ? useSptStore.getState().items.find((s) => s.id === item.documentId)
          : undefined;

      queryClient.invalidateQueries({ queryKey: KEY });
      queryClient.invalidateQueries({ queryKey: ["nota-dinas"] });
      queryClient.invalidateQueries({ queryKey: ["spt"] });
      void useNotaDinasStore.getState().load();
      void useSptStore.getState().load();

      const notifTitle = `${item.documentType} ${item.status}`;
      const notifMessage =
        item.status === "Perlu Revisi"
          ? `${item.nomorDokumen} perlu direvisi. Catatan: ${item.catatan}`
          : `${item.nomorDokumen} telah disetujui oleh ${item.approver}.`;
      const targetUrl = item.documentType === "SPT" ? "/spt" : "/nota-dinas";

      await useNotificationStore
        .getState()
        .addNotification(
          notifTitle,
          notifMessage,
          item.status === "Disetujui" ? "success" : "warning",
          {
            recipientPegawaiId: item.recipientPegawaiId,
            eventKey: `approval:${item.documentType}:${item.documentId}:${item.status}`,
            actionUrl: targetUrl,
          },
        );

      // Kirim notifikasi push ke HP pembuat dokumen & seluruh personil yang ditugaskan saat disetujui
      const assignedIds =
        item.status === "Disetujui"
          ? item.documentType === "Nota Dinas"
            ? (targetNota?.lampiran ?? []).map((l) => l.pegawaiId)
            : (targetSpt?.personil ?? []).map((p) => p.pegawaiId)
          : [];
      notifyPegawaiPush({
        pegawaiIds: [item.recipientPegawaiId, ...assignedIds],
        title: notifTitle,
        body:
          item.status === "Disetujui" && targetNota?.perihal
            ? `${notifMessage} Kegiatan: ${targetNota.perihal}`
            : notifMessage,
        url: targetUrl,
        tag: `approval-${item.documentId}-${item.status}`,
      });

      useActivityStore.getState().add({
        action: "Approval",
        module: item.documentType,
        description: `${item.nomorDokumen}: ${item.status}`,
        user: item.approver,
      });
    },
  });
  const historyDeletion = useMutation({
    mutationFn: (input: { role: UserRole; user: string }) =>
      approvalService.clearHistory(input.role),
    onSuccess: (total, input) => {
      queryClient.invalidateQueries({ queryKey: [...KEY, "history"] });
      useActivityStore.getState().add({
        action: "Delete",
        module: "Approval",
        description: `Membersihkan ${total} riwayat keputusan approval`,
        user: input.user,
      });
    },
  });
  const search = store.search.toLowerCase().trim();
  const pendingItems = (pending.data ?? []).filter(
    (item) =>
      !search ||
      item.nomor.toLowerCase().includes(search) ||
      item.documentType.toLowerCase().includes(search) ||
      (item.documentType === "SPT"
        ? item.untuk.some((x) => x.text.toLowerCase().includes(search))
        : item.perihal.toLowerCase().includes(search)),
  );
  return {
    ...store,
    pendingItems,
    history: history.data ?? [],
    isLoading: pending.isLoading || history.isLoading,
    isSaving: decision.isPending || historyDeletion.isPending,
    error: pending.error ?? history.error,
    decide: (input: ApprovalDecision) => decision.mutateAsync(input),
    clearHistory: (input: { role: UserRole; user: string }) =>
      historyDeletion.mutateAsync(input),
  };
}
