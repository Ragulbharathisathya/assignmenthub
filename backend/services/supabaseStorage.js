class StorageConfigurationError extends Error {
    constructor(message = "Private file storage is not configured.") {
        super(message);
        this.status = 503;
    }
}

class StorageOperationError extends Error {
    constructor(message = "Private file storage request failed.") {
        super(message);
        this.status = 502;
    }
}

const encodeObjectPath = (key) => key.split("/").map(encodeURIComponent).join("/");

const createSupabaseStorage = ({ env = process.env, fetchImpl = globalThis.fetch } = {}) => {
    let privateBucketCheck;
    const getConfiguration = () => {
        const url = env.SUPABASE_URL;
        const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
        const bucket = env.SUPABASE_STORAGE_BUCKET;
        if (!url || !serviceRoleKey || !bucket || typeof fetchImpl !== "function") return null;
        try {
            const parsed = new URL(url);
            if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") return null;
            return { baseUrl: parsed.origin, serviceRoleKey, bucket };
        } catch (_error) {
            return null;
        }
    };

    const isConfigured = () => Boolean(getConfiguration());
    const requireConfiguration = () => {
        const config = getConfiguration();
        if (!config) throw new StorageConfigurationError();
        return config;
    };
    const request = async (url, config) => {
        let response;
        try {
            response = await fetchImpl(url, config);
        } catch (_error) {
            throw new StorageOperationError();
        }
        if (!response.ok) throw new StorageOperationError();
        return response;
    };
    const ensurePrivateBucket = async (config) => {
        if (!privateBucketCheck) {
            const bucketUrl = `${config.baseUrl}/storage/v1/bucket/${encodeURIComponent(config.bucket)}`;
            privateBucketCheck = request(bucketUrl, {
                method: "GET",
                headers: { apikey: config.serviceRoleKey, Authorization: `Bearer ${config.serviceRoleKey}` }
            }).then(async (response) => {
                const bucket = await response.json();
                if (bucket.public !== false) throw new StorageConfigurationError("The configured Supabase bucket must be private.");
            }).catch((error) => {
                privateBucketCheck = null;
                throw error;
            });
        }
        return privateBucketCheck;
    };

    return {
        isConfigured,
        async upload(key, buffer, mimeType) {
            const config = requireConfiguration();
            await ensurePrivateBucket(config);
            const objectUrl = `${config.baseUrl}/storage/v1/object/${encodeURIComponent(config.bucket)}/${encodeObjectPath(key)}`;
            await request(objectUrl, {
                method: "POST",
                headers: {
                    apikey: config.serviceRoleKey,
                    Authorization: `Bearer ${config.serviceRoleKey}`,
                    "Content-Type": mimeType,
                    "x-upsert": "false"
                },
                body: buffer
            });
            return key;
        },
        async createSignedDownloadUrl(key, expiresInSeconds = 60, downloadFilename) {
            const config = requireConfiguration();
            await ensurePrivateBucket(config);
            const signUrl = `${config.baseUrl}/storage/v1/object/sign/${encodeURIComponent(config.bucket)}/${encodeObjectPath(key)}`;
            const response = await request(signUrl, {
                method: "POST",
                headers: {
                    apikey: config.serviceRoleKey,
                    Authorization: `Bearer ${config.serviceRoleKey}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ expiresIn: expiresInSeconds, download: downloadFilename || true })
            });
            const result = await response.json();
            if (!result.signedURL || typeof result.signedURL !== "string") throw new StorageOperationError();
            const signedUrl = new URL(result.signedURL, `${config.baseUrl}/`);
            if (signedUrl.origin !== config.baseUrl) throw new StorageOperationError();
            if (!signedUrl.pathname.startsWith("/storage/v1/")) {
                signedUrl.pathname = `/storage/v1${signedUrl.pathname}`;
            }
            return signedUrl.toString();
        },
        async remove(keys) {
            if (!keys.length) return;
            const config = requireConfiguration();
            await ensurePrivateBucket(config);
            const objectUrl = `${config.baseUrl}/storage/v1/object/${encodeURIComponent(config.bucket)}`;
            await request(objectUrl, {
                method: "DELETE",
                headers: {
                    apikey: config.serviceRoleKey,
                    Authorization: `Bearer ${config.serviceRoleKey}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ prefixes: keys })
            });
        }
    };
};

module.exports = { StorageConfigurationError, StorageOperationError, createSupabaseStorage };
