export const paths = {
  customers: '/customers',
  customerById: (id: string | number) => `/customers/${id}`,
  addresses: '/addresses',
  addressById: (id: string | number) => `/addresses/${id}`,
} as const;