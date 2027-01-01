import axios from 'axios';

const IS_DEV = process.env.NODE_ENV === 'development';
const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || (IS_DEV ? 'http://localhost:8001' : 'https://ai-powered-certificate-generation-and.onrender.com');
const API = `${BACKEND_URL}/api`;

axios.defaults.headers.common['Content-Type'] = 'application/json';

const apiClient = axios.create({
  baseURL: API,
  headers: { 'Content-Type': 'application/json' }
});

function isBackendRequest(config) {
  const url = String(config?.url || '');
  if (!url) return false;
  if (url.startsWith('/api')) return true;
  if (config?.baseURL && String(config.baseURL).startsWith(BACKEND_URL)) return true;
  return url.startsWith(BACKEND_URL);
}

const tokenInterceptor = (config) => {
  // Never leak Bearer JWT tokens to arbitrary third-party origins.
  if (!isBackendRequest(config)) return config;
  // Never attach a stale/expired Bearer token onto refresh/login/register calls.
  if (/\/auth\/(refresh|login|register|forgot-password|reset-password|send-registration-otp)(?:$|\?)/.test(String(config?.url || ''))) {
    return config;
  }
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
};

axios.interceptors.request.use(tokenInterceptor);
apiClient.interceptors.request.use(tokenInterceptor);

export async function downloadCertificatePdf(certId) {
  try {
    const response = await axios.get(`${API}/verify/${encodeURIComponent(certId)}/download-pdf`, {
      responseType: 'blob',
      timeout: 30000
    });
    if (!(response.data instanceof Blob) || !response.data.size) throw new Error('Empty download');
    const url = URL.createObjectURL(response.data);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `Certificate_${certId}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (error) {
    console.error('Download failed', error);
    alert('Failed to download certificate PDF. Please try again.');
  }
}

export { API, BACKEND_URL, apiClient };
export default axios;
