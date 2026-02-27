// API基础路径
const API_BASE = window.location.origin;

// 当前用户
let currentUser = null;

// 数据缓存
let membersCache = [];
let productsCache = [];

// Chart instances
let levelChart = null;
let salesChart = null;

// ============ 初始化 ============

document.addEventListener('DOMContentLoaded', () => {
    // 检查登录状态
    currentUser = JSON.parse(localStorage.getItem('currentUser'));
    if (!currentUser) {
        window.location.href = 'login.html';
        return;
    }
    
    // 显示用户名
    document.getElementById('sidebarUserName').textContent = currentUser.name || currentUser.username;
    document.getElementById('mobileUserName').textContent = currentUser.name || currentUser.username;
    
    // 显示当前日期
    document.getElementById('currentDate').textContent = new Date().toLocaleDateString('zh-CN', {
        year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
    });
    
    // 加载数据
    loadDashboard();
});

// ============ 页面导航 ============

function showPage(page) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.sidebar .nav-link').forEach(n => n.classList.remove('active'));
    
    document.getElementById('page-' + page).classList.add('active');
    event.target.closest('.nav-link').classList.add('active');
    
    // 移动端关闭侧边栏
    if (window.innerWidth < 768) {
        toggleSidebar();
    }
    
    // 加载页面数据
    switch(page) {
        case 'dashboard': loadDashboard(); break;
        case 'members': loadMembers(); break;
        case 'products': loadProducts(); break;
        case 'orders': loadOrders(); loadMembers(); loadProducts(); break;
        case 'benefits': loadBenefits(); break;
        case 'levels': loadLevels(); break;
    }
}

function toggleSidebar() {
    document.querySelector('.sidebar').classList.toggle('show');
    document.querySelector('.overlay').classList.toggle('show');
}

function logout() {
    localStorage.removeItem('currentUser');
    window.location.href = 'login.html';
}

// ============ 数据看板 ============

async function loadDashboard() {
    try {
        const response = await fetch(`${API_BASE}/api/stats/overview`);
        const data = await response.json();
        
        // 更新统计卡片
        document.getElementById('totalMembers').textContent = data.total_members;
        document.getElementById('activeMembers').textContent = data.active_members;
        document.getElementById('totalRevenue').textContent = '¥' + formatNumber(data.total_revenue);
        document.getElementById('expiringMembers').textContent = data.expiring_members;
        
        // 渲染图表
        renderLevelChart(data.level_distribution);
        renderSalesChart(data.product_sales);
        
        // 渲染即将到期列表
        renderExpiringList(data.expiring_benefits);
        
        // 渲染最近会员
        renderRecentMembers(data.recent_members);
        
    } catch (error) {
        console.error('加载数据看板失败:', error);
    }
}

function renderLevelChart(data) {
    const ctx = document.getElementById('levelChart').getContext('2d');
    
    if (levelChart) levelChart.destroy();
    
    levelChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: data.map(d => d.level),
            datasets: [{
                data: data.map(d => d.count),
                backgroundColor: [
                    '#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981'
                ]
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } }
        }
    });
}

function renderSalesChart(data) {
    const ctx = document.getElementById('salesChart').getContext('2d');
    
    if (salesChart) salesChart.destroy();
    
    salesChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: data.map(d => d.product_name || '未知'),
            datasets: [{
                label: '销售额',
                data: data.map(d => d.revenue || 0),
                backgroundColor: '#6366f1'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true } }
        }
    });
}

function renderExpiringList(data) {
    const container = document.getElementById('expiringList');
    if (data.length === 0) {
        container.innerHTML = '<div class="text-center text-muted py-4">暂无即将到期的权益</div>';
        return;
    }
    
    container.innerHTML = data.map(b => `
        <div class="expiring-item ${b.expire_status === '已过期' ? 'expired' : ''}">
            <div class="d-flex justify-content-between align-items-center">
                <div>
                    <strong>${b.member_name}</strong>
                    <small class="text-muted ms-2">${b.product_name}</small>
                </div>
                <div>
                    <small class="text-${b.expire_status === '已过期' ? 'danger' : 'warning'}">${b.expire_status}</small>
                    <small class="text-muted ms-2">${b.remaining_days}天</small>
                </div>
            </div>
            <small class="text-muted">到期：${b.end_date} | ${b.phone || ''}</small>
        </div>
    `).join('');
}

function renderRecentMembers(data) {
    const tbody = document.getElementById('recentMembers');
    tbody.innerHTML = data.map(m => `
        <tr>
            <td>${m.member_id}</td>
            <td>${m.name}</td>
            <td><span class="badge bg-secondary">${m.level}</span></td>
            <td>${m.register_date || '-'}</td>
        </tr>
    `).join('');
}

// ============ 会员管理 ============

async function loadMembers() {
    try {
        const response = await fetch(`${API_BASE}/api/members`);
        membersCache = await response.json();
        renderMembers(membersCache);
    } catch (error) {
        console.error('加载会员失败:', error);
    }
}

function renderMembers(data) {
    const tbody = document.getElementById('memberList');
    tbody.innerHTML = data.map(m => `
        <tr>
            <td>${m.member_id}</td>
            <td>${m.name}</td>
            <td>${m.phone || '-'}</td>
            <td><span class="badge bg-info">${m.level}</span></td>
            <td><span class="badge ${getStatusBadgeClass(m.status)}">${m.status}</span></td>
            <td>¥${formatNumber(m.total_spent || 0)}</td>
            <td>
                <button class="btn btn-sm btn-outline-primary action-btn" onclick="viewMember('${m.member_id}')"><i class="bi bi-eye"></i></button>
                <button class="btn btn-sm btn-outline-secondary action-btn" onclick="editMember('${m.member_id}')"><i class="bi bi-pencil"></i></button>
                <button class="btn btn-sm btn-outline-danger action-btn" onclick="deleteMember('${m.member_id}')"><i class="bi bi-trash"></i></button>
            </td>
        </tr>
    `).join('');
}

function searchMembers() {
    const name = document.getElementById('searchMemberName').value.toLowerCase();
    const level = document.getElementById('searchMemberLevel').value;
    const status = document.getElementById('searchMemberStatus').value;
    
    let filtered = membersCache;
    if (name) filtered = filtered.filter(m => m.name.toLowerCase().includes(name));
    if (level) filtered = filtered.filter(m => m.level === level);
    if (status) filtered = filtered.filter(m => m.status === status);
    
    renderMembers(filtered);
}

function showMemberModal(id = null) {
    document.getElementById('memberModalTitle').textContent = id ? '编辑会员' : '新增会员';
    document.getElementById('memberForm').reset();
    document.getElementById('editMemberId').value = id || '';
    document.getElementById('memberRegisterDate').value = new Date().toISOString().split('T')[0];
    
    if (id) {
        const member = membersCache.find(m => m.member_id === id);
        if (member) {
            document.getElementById('memberName').value = member.name;
            document.getElementById('memberPhone').value = member.phone || '';
            document.getElementById('memberWechat').value = member.wechat || '';
            document.getElementById('memberLevel').value = member.level;
            document.getElementById('memberStatus').value = member.status;
            document.getElementById('memberSource').value = member.source || '';
            document.getElementById('memberRegisterDate').value = member.register_date || '';
            document.getElementById('memberTags').value = member.tags || '';
            document.getElementById('memberRemarks').value = member.remarks || '';
        }
    }
    
    new bootstrap.Modal(document.getElementById('memberModal')).show();
}

function editMember(id) {
    showMemberModal(id);
}

async function saveMember() {
    const id = document.getElementById('editMemberId').value;
    const data = {
        name: document.getElementById('memberName').value,
        phone: document.getElementById('memberPhone').value,
        wechat: document.getElementById('memberWechat').value,
        level: document.getElementById('memberLevel').value,
        status: document.getElementById('memberStatus').value,
        source: document.getElementById('memberSource').value,
        register_date: document.getElementById('memberRegisterDate').value,
        tags: document.getElementById('memberTags').value,
        remarks: document.getElementById('memberRemarks').value
    };
    
    try {
        const url = id ? `${API_BASE}/api/members/${id}` : `${API_BASE}/api/members`;
        const method = id ? 'PUT' : 'POST';
        
        const response = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        if (result.success) {
            bootstrap.Modal.getInstance(document.getElementById('memberModal')).hide();
            loadMembers();
            alert(id ? '会员已更新' : '会员已添加');
        }
    } catch (error) {
        alert('保存失败');
    }
}

async function deleteMember(id) {
    if (!confirm('确定删除该会员？相关订单和权益也会被删除。')) return;
    
    try {
        await fetch(`${API_BASE}/api/members/${id}`, { method: 'DELETE' });
        loadMembers();
        alert('会员已删除');
    } catch (error) {
        alert('删除失败');
    }
}

async function viewMember(id) {
    try {
        const response = await fetch(`${API_BASE}/api/members/${id}/detail`);
        const data = await response.json();
        
        const member = data.member;
        const benefits = data.benefits;
        const orders = data.orders;
        
        document.getElementById('detailContent').innerHTML = `
            <div class="row mb-4">
                <div class="col-md-6">
                    <h6 class="text-muted">基本信息</h6>
                    <table class="table table-sm">
                        <tr><td width="100">会员ID</td><td>${member.member_id}</td></tr>
                        <tr><td>姓名</td><td>${member.name}</td></tr>
                        <tr><td>手机号</td><td>${member.phone || '-'}</td></tr>
                        <tr><td>微信号</td><td>${member.wechat || '-'}</td></tr>
                        <tr><td>等级</td><td><span class="badge bg-info">${member.level}</span></td></tr>
                        <tr><td>状态</td><td><span class="badge ${getStatusBadgeClass(member.status)}">${member.status}</span></td></tr>
                        <tr><td>来源</td><td>${member.source || '-'}</td></tr>
                        <tr><td>注册日期</td><td>${member.register_date || '-'}</td></tr>
                        <tr><td>累计消费</td><td class="text-danger fw-bold">¥${formatNumber(member.total_spent || 0)}</td></tr>
                        <tr><td>购买次数</td><td>${member.purchase_count || 0}次</td></tr>
                    </table>
                </div>
                <div class="col-md-6">
                    <h6 class="text-muted">当前权益 (${benefits.length})</h6>
                    ${benefits.length === 0 ? '<p class="text-muted">暂无权益</p>' : benefits.map(b => `
                        <div class="border rounded p-2 mb-2 ${b.expire_status === '已过期' ? 'bg-light' : ''}">
                            <div class="d-flex justify-content-between">
                                <span>${b.product_name}</span>
                                <span class="badge ${b.expire_status === '正常' ? 'badge-normal' : b.expire_status === '即将到期' ? 'badge-expiring' : 'badge-expired'}">${b.expire_status}</span>
                            </div>
                            <small class="text-muted">到期：${b.end_date} (剩余${b.remaining_days}天)</small>
                        </div>
                    `).join('')}
                </div>
            </div>
            <h6 class="text-muted">订单记录 (${orders.length})</h6>
            <table class="table table-sm">
                <thead><tr><th>订单号</th><th>产品</th><th>金额</th><th>日期</th><th>状态</th></tr></thead>
                <tbody>
                    ${orders.map(o => `
                        <tr>
                            <td>${o.order_id}</td>
                            <td>${o.product_name}</td>
                            <td>¥${formatNumber(o.amount)}</td>
                            <td>${o.order_date}</td>
                            <td><span class="badge bg-success">${o.status}</span></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
        
        new bootstrap.Modal(document.getElementById('detailModal')).show();
    } catch (error) {
        alert('加载详情失败');
    }
}

// ============ 产品管理 ============

async function loadProducts() {
    try {
        const response = await fetch(`${API_BASE}/api/products`);
        productsCache = await response.json();
        renderProducts(productsCache);
    } catch (error) {
        console.error('加载产品失败:', error);
    }
}

function renderProducts(data) {
    const tbody = document.getElementById('productList');
    tbody.innerHTML = data.map(p => `
        <tr>
            <td>${p.product_id}</td>
            <td>${p.name}</td>
            <td><span class="badge bg-secondary">${p.type}</span></td>
            <td>¥${formatNumber(p.price || 0)}</td>
            <td>${p.valid_days ? p.valid_days + '天' : '-'}</td>
            <td><span class="badge ${p.status === '在售' ? 'bg-success' : 'bg-secondary'}">${p.status}</span></td>
            <td>
                <button class="btn btn-sm btn-outline-secondary action-btn" onclick="editProduct('${p.product_id}')"><i class="bi bi-pencil"></i></button>
                <button class="btn btn-sm btn-outline-danger action-btn" onclick="deleteProduct('${p.product_id}')"><i class="bi bi-trash"></i></button>
            </td>
        </tr>
    `).join('');
}

function showProductModal(id = null) {
    document.getElementById('productModalTitle').textContent = id ? '编辑产品' : '新增产品';
    document.getElementById('productForm').reset();
    document.getElementById('editProductId').value = id || '';
    
    if (id) {
        const product = productsCache.find(p => p.product_id === id);
        if (product) {
            document.getElementById('productName').value = product.name;
            document.getElementById('productType').value = product.type;
            document.getElementById('productPrice').value = product.price;
            document.getElementById('productValidDays').value = product.valid_days || '';
            document.getElementById('productBenefits').value = product.benefits || '';
            document.getElementById('productStatus').value = product.status;
        }
    }
    
    new bootstrap.Modal(document.getElementById('productModal')).show();
}

function editProduct(id) {
    showProductModal(id);
}

async function saveProduct() {
    const id = document.getElementById('editProductId').value;
    const data = {
        name: document.getElementById('productName').value,
        type: document.getElementById('productType').value,
        price: parseFloat(document.getElementById('productPrice').value) || 0,
        valid_days: parseInt(document.getElementById('productValidDays').value) || null,
        benefits: document.getElementById('productBenefits').value,
        status: document.getElementById('productStatus').value
    };
    
    try {
        const url = id ? `${API_BASE}/api/products/${id}` : `${API_BASE}/api/products`;
        const method = id ? 'PUT' : 'POST';
        
        const response = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        if (result.success) {
            bootstrap.Modal.getInstance(document.getElementById('productModal')).hide();
            loadProducts();
            alert(id ? '产品已更新' : '产品已添加');
        }
    } catch (error) {
        alert('保存失败');
    }
}

async function deleteProduct(id) {
    if (!confirm('确定删除该产品？')) return;
    
    try {
        await fetch(`${API_BASE}/api/products/${id}`, { method: 'DELETE' });
        loadProducts();
        alert('产品已删除');
    } catch (error) {
        alert('删除失败');
    }
}

// ============ 订单管理 ============

async function loadOrders() {
    try {
        const response = await fetch(`${API_BASE}/api/orders`);
        const data = await response.json();
        renderOrders(data);
    } catch (error) {
        console.error('加载订单失败:', error);
    }
}

function renderOrders(data) {
    const tbody = document.getElementById('orderList');
    tbody.innerHTML = data.map(o => `
        <tr>
            <td>${o.order_id}</td>
            <td>${o.member_name}</td>
            <td>${o.product_name}</td>
            <td>¥${formatNumber(o.amount)}</td>
            <td>${o.order_date}</td>
            <td><span class="badge bg-success">${o.status}</span></td>
            <td>
                <button class="btn btn-sm btn-outline-danger action-btn" onclick="deleteOrder('${o.order_id}')"><i class="bi bi-trash"></i></button>
            </td>
        </tr>
    `).join('');
}

function showOrderModal() {
    document.getElementById('orderForm').reset();
    
    // 填充会员下拉
    const memberSelect = document.getElementById('orderMember');
    memberSelect.innerHTML = '<option value="">请选择会员</option>' + 
        membersCache.map(m => `<option value="${m.member_id}">${m.name} (${m.member_id})</option>`).join('');
    
    // 填充产品下拉
    const productSelect = document.getElementById('orderProduct');
    productSelect.innerHTML = '<option value="">请选择产品</option>' + 
        productsCache.filter(p => p.status === '在售').map(p => `<option value="${p.product_id}" data-price="${p.price}">${p.name} - ¥${p.price}</option>`).join('');
    
    new bootstrap.Modal(document.getElementById('orderModal')).show();
}

function updateOrderAmount() {
    const select = document.getElementById('orderProduct');
    const option = select.options[select.selectedIndex];
    const price = option.dataset.price;
    if (price) {
        document.getElementById('orderAmount').value = price;
    }
}

async function saveOrder() {
    const data = {
        member_id: document.getElementById('orderMember').value,
        product_id: document.getElementById('orderProduct').value,
        amount: parseFloat(document.getElementById('orderAmount').value) || 0,
        payment_method: document.getElementById('orderPayment').value,
        sales_person: document.getElementById('orderSalesPerson').value,
        remarks: document.getElementById('orderRemarks').value
    };
    
    if (!data.member_id || !data.product_id) {
        alert('请选择会员和产品');
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/api/orders`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        if (result.success) {
            bootstrap.Modal.getInstance(document.getElementById('orderModal')).hide();
            loadOrders();
            alert('订单已创建，权益已自动生成');
        }
    } catch (error) {
        alert('保存失败');
    }
}

async function deleteOrder(id) {
    if (!confirm('确定删除该订单？')) return;
    
    try {
        await fetch(`${API_BASE}/api/orders/${id}`, { method: 'DELETE' });
        loadOrders();
        alert('订单已删除');
    } catch (error) {
        alert('删除失败');
    }
}

// ============ 权益管理 ============

async function loadBenefits() {
    try {
        const response = await fetch(`${API_BASE}/api/benefits`);
        const data = await response.json();
        renderBenefits(data);
    } catch (error) {
        console.error('加载权益失败:', error);
    }
}

function renderBenefits(data) {
    const tbody = document.getElementById('benefitList');
    tbody.innerHTML = data.map(b => `
        <tr>
            <td>${b.benefit_id}</td>
            <td>${b.member_name}</td>
            <td>${b.product_name}</td>
            <td>${b.end_date}</td>
            <td><span class="badge ${b.remaining_days <= 0 ? 'badge-expired' : b.remaining_days <= 7 ? 'badge-expiring' : 'badge-normal'}">${b.remaining_days}天</span></td>
            <td><span class="badge ${b.expire_status === '正常' ? 'badge-normal' : b.expire_status === '即将到期' ? 'badge-expiring' : 'badge-expired'}">${b.expire_status}</span></td>
            <td>
                <button class="btn btn-sm btn-outline-primary action-btn" onclick="renewBenefit('${b.benefit_id}', '${b.end_date}')"><i class="bi bi-arrow-clockwise"></i></button>
                <button class="btn btn-sm btn-outline-danger action-btn" onclick="deleteBenefit('${b.benefit_id}')"><i class="bi bi-trash"></i></button>
            </td>
        </tr>
    `).join('');
}

async function showExpiringBenefits() {
    try {
        const response = await fetch(`${API_BASE}/api/benefits/expiring`);
        const data = await response.json();
        renderBenefits(data);
    } catch (error) {
        alert('加载失败');
    }
}

function renewBenefit(id, currentEnd) {
    const newDate = prompt('请输入新的到期日期:', currentEnd);
    if (!newDate) return;
    
    fetch(`${API_BASE}/api/benefits/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ end_date: newDate })
    }).then(() => {
        loadBenefits();
        alert('已续费');
    });
}

async function deleteBenefit(id) {
    if (!confirm('确定删除该权益？')) return;
    
    try {
        await fetch(`${API_BASE}/api/benefits/${id}`, { method: 'DELETE' });
        loadBenefits();
        alert('权益已删除');
    } catch (error) {
        alert('删除失败');
    }
}

// ============ 等级管理 ============

async function loadLevels() {
    try {
        const response = await fetch(`${API_BASE}/api/levels`);
        const data = await response.json();
        renderLevels(data);
    } catch (error) {
        console.error('加载等级失败:', error);
    }
}

function renderLevels(data) {
    const tbody = document.getElementById('levelList');
    tbody.innerHTML = data.map(l => `
        <tr>
            <td><span class="badge bg-info">${l.name}</span></td>
            <td>${l.upgrade_condition || '-'}</td>
            <td>${l.valid_days}天</td>
            <td>${l.benefits || '-'}</td>
            <td>${(l.discount * 10).toFixed(1)}折</td>
            <td>
                <button class="btn btn-sm btn-outline-secondary action-btn" onclick="editLevel('${l.id}')"><i class="bi bi-pencil"></i></button>
                <button class="btn btn-sm btn-outline-danger action-btn" onclick="deleteLevel('${l.id}')"><i class="bi bi-trash"></i></button>
            </td>
        </tr>
    `).join('');
}

function showLevelModal(id = null) {
    document.getElementById('levelModalTitle').textContent = id ? '编辑等级' : '新增等级';
    document.getElementById('levelForm').reset();
    document.getElementById('editLevelId').value = id || '';
    
    new bootstrap.Modal(document.getElementById('levelModal')).show();
}

async function editLevel(id) {
    try {
        const response = await fetch(`${API_BASE}/api/levels`);
        const levels = await response.json();
        const level = levels.find(l => l.id === id);
        
        if (level) {
            document.getElementById('levelModalTitle').textContent = '编辑等级';
            document.getElementById('editLevelId').value = id;
            document.getElementById('levelName').value = level.name;
            document.getElementById('levelCondition').value = level.upgrade_condition || '';
            document.getElementById('levelValidDays').value = level.valid_days;
            document.getElementById('levelBenefits').value = level.benefits || '';
            document.getElementById('levelDiscount').value = level.discount;
            
            new bootstrap.Modal(document.getElementById('levelModal')).show();
        }
    } catch (error) {
        alert('加载等级失败');
    }
}

async function saveLevel() {
    const id = document.getElementById('editLevelId').value;
    const data = {
        name: document.getElementById('levelName').value,
        upgrade_condition: document.getElementById('levelCondition').value,
        valid_days: parseInt(document.getElementById('levelValidDays').value) || 365,
        benefits: document.getElementById('levelBenefits').value,
        discount: parseFloat(document.getElementById('levelDiscount').value) || 1.0
    };
    
    try {
        const url = id ? `${API_BASE}/api/levels/${id}` : `${API_BASE}/api/levels`;
        const method = id ? 'PUT' : 'POST';
        
        const response = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        if (result.success) {
            bootstrap.Modal.getInstance(document.getElementById('levelModal')).hide();
            loadLevels();
            alert(id ? '等级已更新' : '等级已添加');
        }
    } catch (error) {
        alert('保存失败');
    }
}

async function deleteLevel(id) {
    if (!confirm('确定删除该等级？')) return;
    
    try {
        await fetch(`${API_BASE}/api/levels/${id}`, { method: 'DELETE' });
        loadLevels();
        alert('等级已删除');
    } catch (error) {
        alert('删除失败');
    }
}

// ============ 工具函数 ============

function formatNumber(num) {
    return new Intl.NumberFormat('zh-CN').format(num);
}

function getStatusBadgeClass(status) {
    switch(status) {
        case '活跃': return 'bg-success';
        case '待续费': return 'bg-warning';
        case '已过期': return 'bg-danger';
        case '沉睡': return 'bg-secondary';
        default: return 'bg-secondary';
    }
}
