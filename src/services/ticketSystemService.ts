import apiClient from './api';

export interface TicketResult<T> {
  success: boolean;
  data: T | null;
  message?: string;
  pagination?: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface TicketSummary {
  ticket_id: number;
  ticket_number: string;
  ticket_date: string;
  ticket_status: string;
  priority?: string;
  issue_title: string;
  creator_name?: string;
  engineer_name?: string;
  ticket_type_name?: string;
  ticket_category_name?: string;
  updated_at?: string;
}

const unwrap = <T>(response: any): TicketResult<T> => {
  const body = response?.data;
  return {
    success: Boolean(response?.success && body?.success),
    data: body?.data ?? null,
    message: body?.message ?? response?.message ?? response?.error,
    pagination: body?.pagination,
  };
};

class TicketSystemService {
  dashboard = async () =>
    unwrap<any>(await apiClient.get('/ticketingsystem/dashboard'));
  list = async (params: Record<string, any>) =>
    unwrap<TicketSummary[]>(
      await apiClient.get('/ticketingsystem/tickets', {params}),
    );
  detail = async (id: number) =>
    unwrap<any>(await apiClient.get(`/ticketingsystem/tickets/${id}`));
  masters = async () =>
    unwrap<any>(await apiClient.get('/ticketingsystem/masters'));
  categories = async (ticketTypeId: number) =>
    unwrap<any[]>(
      await apiClient.get('/ticketingsystem/categories', {
        params: {ticket_type_id: ticketTypeId},
      }),
    );
  create = async (payload: Record<string, any>, files: any[] = []) => {
    if (!files.length) {
      return unwrap<any>(
        await apiClient.post('/ticketingsystem/tickets', payload),
      );
    }

    const formData = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(key, String(value));
      }
    });
    files.forEach((file) => {
      formData.append('files[]', {
        uri: file.uri,
        name: file.name,
        type: file.mimeType || 'application/octet-stream',
      } as any);
    });

    return unwrap<any>(
      await apiClient.post('/ticketingsystem/tickets', formData),
    );
  };
  uploadAttachments = async (id: number, files: any[]) => {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append('files[]', {
        uri: file.uri,
        name: file.name,
        type: file.mimeType,
      } as any);
    });
    return unwrap<any>(
      await apiClient.post(
        `/ticketingsystem/tickets/${id}/attachments`,
        formData,
      ),
    );
  };
  assign = async (id: number, payload: Record<string, any>) =>
    unwrap<any>(
      await apiClient.post(`/ticketingsystem/tickets/${id}/assign`, payload),
    );
  update = async (id: number, payload: Record<string, any>) =>
    unwrap<any>(
      await apiClient.post(`/ticketingsystem/tickets/${id}/update`, payload),
    );
  close = async (id: number, payload: Record<string, any>) =>
    unwrap<any>(
      await apiClient.post(`/ticketingsystem/tickets/${id}/close`, payload),
    );
  verify = async (id: number, payload: Record<string, any>) =>
    unwrap<any>(
      await apiClient.post(`/ticketingsystem/tickets/${id}/verify`, payload),
    );
  tracking = async (ticketNumber: string) =>
    unwrap<any>(
      await apiClient.get(
        `/ticketingsystem/tracking/${encodeURIComponent(ticketNumber)}`,
      ),
    );
  report = async (from: string, to: string) =>
    unwrap<any>(
      await apiClient.get('/ticketingsystem/reports/performance', {
        params: {from, to},
      }),
    );
  reportTickets = async (from: string, to: string, page = 1) =>
    unwrap<TicketSummary[]>(
      await apiClient.get('/ticketingsystem/reports/tickets', {
        params: {from, to, page, per_page: 30},
      }),
    );
}

export default new TicketSystemService();
