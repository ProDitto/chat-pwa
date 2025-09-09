// const API_BASE_URL = 'http://localhost:3001/api';
const API_BASE_URL = 'https://probable-spoon-g4xq4jx9v64xhw9gw-3001.app.github.dev/api';

class APIClient {
  private baseURL: string;

  constructor(baseURL: string) {
    this.baseURL = baseURL;
  }

  private async request(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<any> {
    const url = `${this.baseURL}${endpoint}`;
    
    const config: RequestInit = {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      credentials: 'include', // Include cookies for refresh tokens
      ...options,
    };

    // Add authorization header if token exists
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers = {
        ...config.headers,
        Authorization: `Bearer ${token}`,
      };
    }

    try {
      const response = await fetch(url, config);
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new APIError(response.status, errorData);
      }
      
      return await response.json();
    } catch (error) {
      if (error instanceof APIError) {
        throw error;
      }
      throw new APIError(0, { message: 'Network error' });
    }
  }

  async get(endpoint: string, options?: RequestInit): Promise<any> {
    return this.request(endpoint, { method: 'GET', ...options });
  }

  async post(endpoint: string, data?: any, options?: RequestInit): Promise<any> {
    return this.request(endpoint, {
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
      ...options,
    });
  }

  async put(endpoint: string, data?: any, options?: RequestInit): Promise<any> {
    return this.request(endpoint, {
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
      ...options,
    });
  }

  async delete(endpoint: string, options?: RequestInit): Promise<any> {
    return this.request(endpoint, { method: 'DELETE', ...options });
  }

  async upload(endpoint: string, formData: FormData, options?: RequestInit): Promise<any> {
    const config: RequestInit = {
      method: 'POST',
      body: formData,
      credentials: 'include',
      ...options,
    };

    // Add authorization header
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers = {
        ...config.headers,
        Authorization: `Bearer ${token}`,
      };
    }

    const response = await fetch(`${this.baseURL}${endpoint}`, config);
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new APIError(response.status, errorData);
    }
    
    return await response.json();
  }
}

export class APIError extends Error {
  status: number;
  errors: any[];

  constructor(status: number, data: any) {
    super(data.message || 'API Error');
    this.status = status;
    this.errors = data.errors || [];
    this.name = 'APIError';
  }

  get firstError() {
    return this.errors[0];
  }
}

export const api = new APIClient(API_BASE_URL);