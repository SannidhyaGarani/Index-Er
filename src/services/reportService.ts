import { callFunction } from '../firebase/functions';

export type ReportType = 'census' | 'mortality' | 'mlc' | 'hourly';

export interface ReportRequest {
  type: ReportType;
  from: string; // YYYY-MM-DD (IST)
  to: string;   // YYYY-MM-DD (IST)
  departmentId?: string;
}

export const getReportCallable = async (payload: ReportRequest) => {
  return callFunction<ReportRequest, any>('getReport', payload);
};
