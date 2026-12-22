export interface NotificationResponseDto {
  id: string | number;
  recipientId: string | number;
  title: string;
  message: string;
  targetUrl: string | null;
  isRead: boolean;
  createdAt: Date | string;
}

export interface CreateNotificationInput {
  recipientId: bigint | number | string;
  title: string;
  message: string;
  targetUrl?: string | null;
}
