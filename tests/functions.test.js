const {
    normalizeUser,
    indexUsers,
    searchUsers,
    getUserRevenueMap,
    getTopCustomers,
    fetchWithRetry,
    syncUsersToServer
} = require('../src/functions');

// Тесты для normalizeUser
test('normalizeUser works', () => {
    const user = { id: 1, name: '  John  ', city: '  NY  ', tags: ['a', 'b', 'a'] };
    expect(normalizeUser(user)).toEqual({ id: 1, name: 'John', city: 'ny', tags: ['a', 'b'] });
});

test('normalizeUser handles empty tags', () => {
    const user = { id: 2, name: 'Jane', city: 'Boston', tags: [] };
    expect(normalizeUser(user).tags).toEqual([]);
});

// Тесты для indexUsers
test('indexUsers creates byId', () => {
    const users = [{ id: 1, name: 'John', city: 'NY', tags: [] }];
    const { byId } = indexUsers(users);
    expect(byId[1].id).toBe(1);
});

test('indexUsers creates byCity', () => {
    const users = [
        { id: 1, name: 'John', city: 'NY', tags: [] },
        { id: 2, name: 'Jane', city: 'NY', tags: [] }
    ];
    const { byCity } = indexUsers(users);
    expect(byCity['ny']).toHaveLength(2);
});

// Тесты для searchUsers
test('searchUsers finds by name', () => {
    const users = [{ id: 1, name: 'John', city: '', tags: [] }];
    expect(searchUsers(users, 'John')).toHaveLength(1);
});

test('searchUsers finds by tag', () => {
    const users = [{ id: 1, name: '', city: '', tags: ['js'] }];
    expect(searchUsers(users, 'js')).toHaveLength(1);
});

test('searchUsers sorts name matches first', () => {
    const users = [
        { id: 1, name: 'Bob', city: '', tags: ['python'] },
        { id: 2, name: 'Alice Python', city: '', tags: [] }
    ];
    const res = searchUsers(users, 'python');
    expect(res[0].name).toBe('Alice Python');
});

// Тесты для getUserRevenueMap
test('getUserRevenueMap calculates revenue', () => {
    const users = [{ id: 1 }];
    const orders = [{ userId: 1, amount: 100, status: 'paid' }];
    const map = getUserRevenueMap(users, orders);
    expect(map.get(1)).toBe(100);
});

// Тесты для getTopCustomers
test('getTopCustomers returns sorted', () => {
    const users = [
        { id: 1, name: 'John' },
        { id: 2, name: 'Jane' }
    ];
    const orders = [
        { userId: 1, amount: 100, status: 'paid' },
        { userId: 2, amount: 200, status: 'paid' }
    ];
    const top = getTopCustomers(users, orders, 1);
    expect(top[0].name).toBe('Jane');
});

// Тесты для fetchWithRetry
test('fetchWithRetry succeeds', async () => {
    const fn = jest.fn().mockResolvedValue('ok');
    expect(await fetchWithRetry(fn, 3, 100)).toBe('ok');
});

test('fetchWithRetry retries', async () => {
    const fn = jest.fn()
        .mockRejectedValueOnce(new Error('fail'))
        .mockResolvedValue('ok');
    expect(await fetchWithRetry(fn, 2, 100)).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
});

// Тесты для syncUsersToServer
test('syncUsersToServer sends in batches', async () => {
    const users = [
        { id: 1, name: 'John', city: 'NY', tags: [] },
        { id: 2, name: 'Jane', city: 'Boston', tags: [] },
        { id: 3, name: 'Bob', city: 'Chicago', tags: [] }
    ];
    const fn = jest.fn().mockResolvedValue({ ok: true });
    const res = await syncUsersToServer(fn, users);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(res.sent).toBe(3);
});

test('syncUsersToServer handles partial failures', async () => {
    const users = [
        { id: 1, name: 'John', city: 'NY', tags: [] },
        { id: 2, name: 'Jane', city: 'Boston', tags: [] },
        { id: 3, name: 'Bob', city: 'Chicago', tags: [] }
    ];
    const fn = jest.fn()
        .mockResolvedValueOnce({ ok: false, failedIds: [1] })
        .mockResolvedValueOnce({ ok: true })
        .mockResolvedValueOnce({ ok: false, failedIds: [1] });
    
    const res = await syncUsersToServer(fn, users);
    expect(res.sent).toBe(2);
    expect(res.failed).toBe(1);
});

test('syncUsersToServer handles all failing', async () => {
    const users = [
        { id: 1, name: 'John', city: 'NY', tags: [] },
        { id: 2, name: 'Jane', city: 'Boston', tags: [] }
    ];
    const fn = jest.fn()
        .mockResolvedValueOnce({ ok: false, failedIds: [1, 2] })
        .mockResolvedValueOnce({ ok: false, failedIds: [1, 2] });
    
    const res = await syncUsersToServer(fn, users);
    expect(res.sent).toBe(0);
    expect(res.failed).toBe(2);
});

test('syncUsersToServer handles empty users', async () => {
    const fn = jest.fn();
    const res = await syncUsersToServer(fn, []);
    expect(res.sent).toBe(0);
    expect(res.failed).toBe(0);
});