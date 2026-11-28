import { useToast } from './toast'
import { asError } from '@/types'

export function useCatchError() {
  async function catchError(e: unknown) {
    const toast = useToast()
    const err = asError(e)
    toast.error(err.response?.data?.message ?? err.message ?? String(e))
  }
  return { catchError }
}
