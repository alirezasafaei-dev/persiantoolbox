import type {
  PaymentConfig,
  PaymentGatewayAdapter,
  PaymentResult,
  PaymentVerificationResult,
  CheckoutRequest,
  CheckoutResult,
  CallbackRequest,
  CallbackResult,
} from '../types';

const REQUEST_TIMEOUT_MS = 10_000;

type ZarinpalData = {
  code?: number;
  authority?: string;
  amount?: number;
  ref_id?: string | number;
  [key: string]: unknown;
};

type ZarinpalResponse = {
  data?: ZarinpalData;
  errors?: { message?: string };
};

async function postJson(
  baseUrl: string,
  path: string,
  body: Record<string, unknown>,
): Promise<ZarinpalResponse> {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  let payload: ZarinpalResponse;
  try {
    payload = (await response.json()) as ZarinpalResponse;
  } catch {
    throw new Error(`Zarinpal returned invalid JSON (${response.status})`);
  }

  if (!response.ok) {
    throw new Error(payload.errors?.message ?? `Zarinpal HTTP ${response.status}`);
  }
  return payload;
}

export function createZarinpalAdapter(config: PaymentConfig): PaymentGatewayAdapter {
  // Zarinpal's current API and StartPay host. The legacy api host drops the
  // StartPay path and authority when redirecting customers to its homepage.
  const baseUrl = config.sandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com';

  return {
    async inquirePayment(authority) {
      const response = await postJson(baseUrl, '/pg/v4/payment/inquiry.json', {
        merchant_id: config.merchantId,
        authority,
      });
      if (response.data?.code !== 100) {
        return undefined;
      }
      if (
        response.errors !== undefined &&
        !(Array.isArray(response.errors) && response.errors.length === 0)
      ) {
        return undefined;
      }
      const status = response.data['status'];
      switch (status) {
        case 'IN_BANK':
        case 'FAILED':
        case 'PAID':
        case 'VERIFIED':
        case 'REVERSED':
          return status;
        default:
          return undefined;
      }
    },
    async createPayment(
      amount: number,
      description: string,
      metadata?: Record<string, unknown>,
    ): Promise<PaymentResult> {
      const response = await postJson(baseUrl, '/pg/v4/payment/request.json', {
        merchant_id: config.merchantId,
        amount,
        description,
        callback_url: config.callbackUrl,
        ...(metadata ? { metadata } : {}),
      });
      if (response.data?.code === 100 && typeof response.data.authority === 'string') {
        return {
          success: true,
          authority: response.data.authority,
          paymentUrl: `${baseUrl}/pg/StartPay/${response.data.authority}`,
        };
      }
      return { success: false, error: response.errors?.message ?? 'Zarinpal request failed' };
    },

    async verifyPayment(authority: string, amount: number): Promise<PaymentVerificationResult> {
      const response = await postJson(baseUrl, '/pg/v4/payment/verify.json', {
        merchant_id: config.merchantId,
        amount,
        authority,
      });
      if (response.data?.code === 100 || response.data?.code === 101) {
        return {
          success: true,
          ...(typeof response.data.amount === 'number' ? { amount: response.data.amount } : {}),
          ...(response.data.ref_id !== undefined ? { refId: String(response.data.ref_id) } : {}),
        };
      }
      return {
        success: false,
        error: response.errors?.message ?? 'Zarinpal verification failed',
      };
    },

    async createCheckout(request: CheckoutRequest): Promise<CheckoutResult> {
      const response = await postJson(baseUrl, '/pg/v4/payment/request.json', {
        merchant_id: config.merchantId,
        amount: request.amount,
        description: request.description,
        callback_url: request.callbackUrl,
        metadata: { order_id: request.paymentId },
      });
      if (response.data?.code === 100 && typeof response.data.authority === 'string') {
        return {
          redirectUrl: `${baseUrl}/pg/StartPay/${response.data.authority}`,
          gatewayRef: `zarinpal_${response.data.authority}`,
        };
      }
      throw new Error(response.errors?.message ?? 'Zarinpal checkout request failed');
    },

    async verifyCallback(request: CallbackRequest): Promise<CallbackResult> {
      const authority = request.payload['Authority'];
      const status = request.payload['Status'];
      if (!authority || status !== 'OK') {
        return { result: 'pending' };
      }

      const amount = Number(request.payload['Amount']);
      if (!Number.isSafeInteger(amount) || amount <= 0) {
        return { result: 'pending', raw: { error: 'Invalid server-resolved amount' } };
      }

      const response = await postJson(baseUrl, '/pg/v4/payment/verify.json', {
        merchant_id: config.merchantId,
        amount,
        authority,
      }).catch(() => undefined);
      if (
        (response?.data?.code === 100 || response?.data?.code === 101) &&
        (response.data.amount === undefined || response.data.amount === amount) &&
        ((response.data.code === 101 && response.data.ref_id === undefined) ||
          (typeof response.data.ref_id === 'number' &&
            Number.isSafeInteger(response.data.ref_id) &&
            response.data.ref_id > 0) ||
          (typeof response.data.ref_id === 'string' && response.data.ref_id.trim().length > 0))
      ) {
        return {
          result: 'succeeded',
          paidAt: new Date().toISOString(),
          raw: response.data,
        };
      }
      // Rejected or unavailable verification leaves the authority unresolved.
      // Even -51 does not establish that the same authority cannot be paid later.
      return { result: 'pending' };
    },
  };
}
