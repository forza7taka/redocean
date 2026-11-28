import { useToast } from './toast'

export function useCatchError() {
  async function catchError(e) {
    const toast = useToast()
    if (e?.response?.data?.message) {
      toast.error(e.response.data.message)
    } else if (e?.message) {
      toast.error(e.message)
    } else {
      toast.error(e)
    }
  }
  return { catchError }
}
