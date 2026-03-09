/**
 * API Service for SIDAPEK
 * Handles communication with either local Express backend or Google Apps Script
 */

export const IS_GAS = (import.meta as any).env.VITE_USE_GAS === 'true' && (typeof window !== 'undefined' ? localStorage.getItem('SIDAPEK_MODE') !== 'local' : true);
export const GAS_URL = (import.meta as any).env.VITE_GAS_URL || '';

// Use a local variable to avoid issues with global fetch in some environments
// We use a function wrapper to ensure we always get the current global fetch
const getFetch = () => {
  if (typeof window !== 'undefined' && window.fetch) {
    return window.fetch.bind(window);
  }
  return fetch;
};

const fetchFn = getFetch();

async function request(action: string, data?: any, token?: string) {
  if (IS_GAS) {
    const trimmedUrl = GAS_URL.trim();
    if (!trimmedUrl.startsWith('https://script.google.com/macros/s/')) {
      return { 
        status: 'error', 
        message: 'GAS_URL tidak valid. Pastikan URL adalah "Web App" yang di-deploy (dimulai dengan https://script.google.com/macros/s/...)' 
      };
    }
    
    if (!trimmedUrl.endsWith('/exec')) {
      return { 
        status: 'error', 
        message: 'GAS_URL tidak lengkap. Pastikan URL diakhiri dengan "/exec" (URL Web App Deployment).' 
      };
    }

    try {
      console.log(`Fetching from GAS: ${trimmedUrl} (Action: ${action})`);
      
      // Use a controller to add a timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        controller.abort('timeout');
      }, 120000);

      const response = await fetchFn(trimmedUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain',
        },
        body: JSON.stringify({ action, data, token }),
        signal: controller.signal
      });
      
      clearTimeout(timeoutId);
      
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const text = await response.text();
      
      try {
        return JSON.parse(text);
      } catch (e) {
        console.error('Failed to parse GAS response as JSON:', text);
        return { 
          status: 'error', 
          message: 'Respon dari Google Sheets bukan format JSON yang valid. Pastikan Script sudah di-deploy dengan benar.' 
        };
      }
    } catch (error: any) {
      console.error('GAS Request Error:', error);
      
      let helpMessage = 'Gagal terhubung ke Google Sheets.';
      if (error.name === 'AbortError' || error.name === 'TimeoutError' || (error instanceof Error && error.message.includes('aborted'))) {
        helpMessage = 'Koneksi ke Google Sheets terputus atau timeout. Periksa koneksi internet Anda.';
      } else if (error.message === 'Failed to fetch') {
        helpMessage = 'Gagal menghubungkan ke Google Apps Script (Failed to fetch).';
        helpMessage += '\n\nLangkah Perbaikan:';
        helpMessage += '\n1. Pastikan VITE_GAS_URL di .env atau Secrets sudah benar.';
        helpMessage += '\n2. Pastikan Script sudah di-deploy sebagai "Web App".';
        helpMessage += '\n3. Pastikan "Who has access" diatur ke "Anyone" (PENTING).';
        helpMessage += '\n4. Pastikan Anda sudah memberikan izin (Authorize) pada script.';
        helpMessage += '\n5. Coba buka URL Script langsung di browser untuk memastikan ia aktif.';
      } else {
        helpMessage += ' Error: ' + error.message;
      }
      
      return { 
        status: 'error', 
        message: helpMessage 
      };
    }
  } else {
    // Local Express API
    const headers: any = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = token;

    let url = `/api/${action.replace(/([A-Z])/g, '-$1').toLowerCase()}`;
    
    const routeMap: Record<string, string> = {
      'getStats': '/api/stats',
      'getResidents': '/api/residents',
      'saveResident': '/api/residents',
      'deleteResident': `/api/residents/${data?.nik}`,
      'getUsers': '/api/users',
      'saveUser': '/api/users',
      'deleteUser': `/api/users/${data?.username}`,
      'getLogs': '/api/logs',
      'updateProfile': '/api/update-profile',
      'changePassword': '/api/change-password',
      'importResidents': '/api/residents/import',
      'bulkDeleteResidents': '/api/residents/bulk-delete',
      'getVillageInfo': '/api/village-info',
      'updateVillageInfo': '/api/village-info',
      'getVillageData': `/api/village-data/${data?.key}`,
      'saveVillageData': `/api/village-data/${data?.key}`,
      'login': '/api/login',
      'getResidentHistory': `/api/residents/history/${data?.nik}`
    };

    url = routeMap[action] || url;
    const method = action.startsWith('delete') ? 'DELETE' : (action.startsWith('get') ? 'GET' : 'POST');
    
    try {
      const options: any = { method, headers };
      if (method !== 'GET') options.body = JSON.stringify(data);

      const response = await fetchFn(url, options);
      return await response.json();
    } catch (error: any) {
      console.error('Local API Error:', error);
      return { status: 'error', message: 'Gagal terhubung ke server: ' + error.message };
    }
  }
}

export const apiService = {
  login: (data: any) => request('login', data),
  getStats: (token: string) => request('getStats', null, token),
  getResidents: (token: string) => request('getResidents', null, token),
  saveResident: (data: any, token: string) => request('saveResident', data, token),
  deleteResident: (nik: string, token: string) => request('deleteResident', { nik }, token),
  getUsers: (token: string) => request('getUsers', null, token),
  saveUser: (data: any, token: string) => request('saveUser', data, token),
  deleteUser: (username: string, token: string) => request('deleteUser', { username }, token),
  getLogs: (token: string) => request('getLogs', null, token),
  updateProfile: (data: any, token: string) => request('updateProfile', data, token),
  changePassword: (data: any, token: string) => request('changePassword', data, token),
  importResidents: (data: any, token: string) => request('importResidents', data, token),
  bulkDeleteResidents: (niks: string[], token: string) => request('bulkDeleteResidents', { niks }, token),
  getVillageInfo: (token: string) => request('getVillageInfo', null, token),
  updateVillageInfo: (data: any, token: string) => request('updateVillageInfo', data, token),
  getVillageData: (key: string, token: string) => request('getVillageData', { key }, token),
  saveVillageData: (key: string, value: any, token: string) => request('saveVillageData', { key, value }, token),
  getResidentHistory: (nik: string, token: string) => request('getResidentHistory', { nik }, token),
};
