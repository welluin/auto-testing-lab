// 1. Нормализация
function normalizeUser(user) {
    return {
        id: user.id,
        name: user.name.trim(),
        city: user.city.trim().toLowerCase(),
        tags: [...new Set(user.tags.map(t => t.trim().toLowerCase()))]
    };
}

// 2. Индексация
function indexUsers(users) {
    const byId = {};
    const byCity = {};
    
    users.forEach(user => {
        const u = normalizeUser(user);
        byId[u.id] = u;
        if (!byCity[u.city]) byCity[u.city] = [];
        byCity[u.city].push(u);
    });
    
    return { byId, byCity };
}

// 3. Поиск
function searchUsers(users, query) {
    if (!query) return [];
    
    const q = query.toLowerCase();
    const result = [];
    
    users.forEach(user => {
        const nameMatch = user.name.toLowerCase().includes(q);
        const tagMatch = user.tags.some(t => t.toLowerCase().includes(q));
        
        if (nameMatch || tagMatch) {
            result.push({ ...user, type: nameMatch ? 0 : 1 });
        }
    });
    
    result.sort((a, b) => {
        if (a.type !== b.type) return a.type - b.type;
        if (a.name < b.name) return -1;
        if (a.name > b.name) return 1;
        return 0;
    });
    
    return result.map(({ type, ...user }) => user);
}

// 4. Доходы
function getUserRevenueMap(users, orders) {
    const map = new Map();
    users.forEach(u => map.set(u.id, 0));
    orders.forEach(o => {
        if (o.status === 'paid') {
            map.set(o.userId, map.get(o.userId) + o.amount);
        }
    });
    return map;
}

// 5. Топ клиентов
function getTopCustomers(users, orders, limit) {
    const revenues = getUserRevenueMap(users, orders);
    const list = [];
    
    revenues.forEach((revenue, id) => {
        if (revenue > 0) {
            const user = users.find(u => u.id === id);
            list.push({ id, name: user.name, revenue });
        }
    });
    
    list.sort((a, b) => b.revenue - a.revenue);
    return list.slice(0, limit);
}

// 6. Повторные попытки
async function fetchWithRetry(fetchFn, retries, delay) {
    let error;
    for (let i = 0; i <= retries; i++) {
        try {
            return await fetchFn();
        } catch (err) {
            error = err;
            if (i < retries) await new Promise(r => setTimeout(r, delay));
        }
    }
    throw error;
}

// 7. Синхронизация - самая простая версия
async function syncUsersToServer(sendFn, users) {
    const normalized = users.map(normalizeUser);
    let successIds = [];
    
    // Первая отправка
    for (let i = 0; i < normalized.length; i += 2) {
        const batch = normalized.slice(i, i + 2);
        const res = await sendFn(batch);
        
        if (res.ok) {
            batch.forEach(u => successIds.push(u.id));
        } else {
            const failed = res.failedIds || batch.map(u => u.id);
            batch.forEach(u => {
                if (!failed.includes(u.id)) successIds.push(u.id);
            });
        }
    }
    
    // Повторная отправка
    const allIds = normalized.map(u => u.id);
    let firstFailed = allIds.filter(id => !successIds.includes(id));
    
    if (firstFailed.length > 0) {
        const toRetry = normalized.filter(u => firstFailed.includes(u.id));
        let finalFailed = [];
        
        for (let i = 0; i < toRetry.length; i += 2) {
            const batch = toRetry.slice(i, i + 2);
            const res = await sendFn(batch);
            
            if (res.ok) {
                batch.forEach(u => successIds.push(u.id));
            } else {
                const failed = res.failedIds || batch.map(u => u.id);
                finalFailed.push(...failed);
                batch.forEach(u => {
                    if (!failed.includes(u.id)) successIds.push(u.id);
                });
            }
        }
        
        return {
            sent: successIds.length,
            failed: finalFailed.length,
            failedIds: finalFailed
        };
    }
    
    return {
        sent: successIds.length,
        failed: 0,
        failedIds: []
    };
}

module.exports = {
    normalizeUser,
    indexUsers,
    searchUsers,
    getUserRevenueMap,
    getTopCustomers,
    fetchWithRetry,
    syncUsersToServer
};