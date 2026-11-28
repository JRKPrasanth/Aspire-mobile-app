type CrashBreadcrumb = {
  timestamp: string;
  source: string;
  message: string;
  details?: Record<string, any>;
};

class CrashBreadcrumbService {
  private sanitize(details?: Record<string, any>) {
    if (!details) {
      return undefined;
    }

    try {
      return JSON.parse(JSON.stringify(details));
    } catch (_error) {
      return {note: 'Failed to serialize breadcrumb details'};
    }
  }

  async add(source: string, message: string, details?: Record<string, any>) {
    const entry: CrashBreadcrumb = {
      timestamp: new Date().toISOString(),
      source,
      message,
      details: this.sanitize(details),
    };

    console.log('[CrashBreadcrumb]', source, message, entry.details || '');
  }

  async getAll(): Promise<CrashBreadcrumb[]> {
    return [];
  }

  async dumpToConsole(_label: string) {
  }
}

export default new CrashBreadcrumbService();
