import { PrismaClient } from '@prisma/client'
import { PrismaNeon, PrismaNeonHttp } from '@prisma/adapter-neon'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { neonConfig } from '@neondatabase/serverless'

const globalForPrisma = global as unknown as { prisma: PrismaClient }
const requestClients = new WeakMap<object, PrismaClient>()

// Create the deadline per query, never at client/module initialization time.
neonConfig.fetchFunction = (input: RequestInfo | URL, init?: RequestInit) => {
  const deadline = AbortSignal.timeout(15_000)
  return fetch(input, {
    ...init,
    signal: init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline,
  })
}

function getConnectionString(): string {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured')
  }

  return connectionString
}

function createPrismaClient(): PrismaClient {
  // HTTP avoids cross-request sockets; the Prisma engine must also belong to
  // one request so its initialization promises cannot outlive that request.
  return new PrismaClient({
    adapter: new PrismaNeonHttp(getConnectionString(), {}),
    log: process.env.NODE_ENV === 'development' ? ['query'] : [],
  })
}

export function createTransactionalPrismaClient(): PrismaClient {
  const connectionString = getConnectionString()
  return new PrismaClient({
    adapter: new PrismaNeon({ connectionString }),
    log: process.env.NODE_ENV === 'development' ? ['query'] : [],
  })
}

function getPrismaClient(): PrismaClient {
  let context: object | undefined
  try {
    context = getCloudflareContext().ctx
  } catch {
    // Build workers and Node scripts do not have a Cloudflare request context.
  }

  if (context) {
    let client = requestClients.get(context)
    if (!client) {
      client = createPrismaClient()
      requestClients.set(context, client)
    }
    return client
  }

  return globalForPrisma.prisma ??= createPrismaClient()
}

// Keep existing call sites while resolving the client inside the active request.
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = getPrismaClient()
    const value = Reflect.get(client, property, client)
    return typeof value === 'function' ? value.bind(client) : value
  },
})
