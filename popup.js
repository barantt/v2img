// Popup界面脚本
document.addEventListener('DOMContentLoaded', function() {
    const captureBtn = document.getElementById('captureBtn');
    const helpBtn = document.getElementById('helpBtn');
    const feedbackBtn = document.getElementById('feedbackBtn');

    // 获取截图选项
    function getCaptureOptions() {
        const captureType = document.querySelector('input[name="captureType"]:checked').value;
        const includeHeader = document.getElementById('includeHeader').checked;
        const highlightArea = document.getElementById('highlightArea').checked;
        const handleCorsImages = document.getElementById('handleCorsImages').checked;

        return {
            captureType,
            includeHeader,
            highlightArea,
            handleCorsImages
        };
    }

    // 截图按钮点击事件
    captureBtn.addEventListener('click', function() {
        // 显示加载状态
        const originalContent = captureBtn.innerHTML;
        captureBtn.innerHTML = '<span class="btn-icon">⏳</span><span>正在截图...</span>';
        captureBtn.disabled = true;

        // 获取截图选项
        const options = getCaptureOptions();

        // 发送截图命令到当前标签页
        chrome.runtime.sendMessage({
            action: 'capture',
            options: options
        }, function(response) {
            // 恢复按钮状态
            setTimeout(() => {
                captureBtn.innerHTML = originalContent;
                captureBtn.disabled = false;
            }, 1000);
        });

        // 关闭popup窗口
        setTimeout(() => {
            window.close();
        }, 500);
    });

    // 帮助按钮
    helpBtn.addEventListener('click', function(e) {
        e.preventDefault();
        alert('使用说明：\n\n1. 在V2EX网站上打开任意页面\n2. 点击"立即截图"按钮或使用快捷键\n3. 等待截图完成，图片会自动下载\n\n快捷键：\n• Windows/Linux: Ctrl+Shift+V\n• Mac: Cmd+Shift+V');
    });

    // 反馈按钮
    feedbackBtn.addEventListener('click', function(e) {
        e.preventDefault();
        alert('如有问题或建议，请通过以下方式联系：\n\n• GitHub Issues\n• 邮箱反馈\n• V2EX私信\n\n感谢您的使用！');
    });

    // 检查当前页面是否为V2EX
    chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
        const currentTab = tabs[0];
        const isV2EX = currentTab && currentTab.url && (
            currentTab.url.includes('v2ex.com') ||
            currentTab.url.includes('www.v2ex.com')
        );

        if (!isV2EX) {
            // 非V2EX页面时禁用截图按钮
            captureBtn.disabled = true;
            captureBtn.innerHTML = '<span class="btn-icon">⚠️</span><span>请在V2EX网站使用</span>';
            captureBtn.style.background = 'linear-gradient(135deg, #94a3b8 0%, #64748b 100%)';

            // 添加提示信息
            const infoCard = document.querySelector('.info-card');
            const warning = document.createElement('div');
            warning.style.cssText = `
                background: #fef2f2;
                border: 1px solid #fecaca;
                border-radius: 6px;
                padding: 8px 12px;
                margin-top: 12px;
                font-size: 12px;
                color: #dc2626;
            `;
            warning.innerHTML = '⚠️ 请在V2EX网站上使用此插件';
            infoCard.appendChild(warning);
        }
    });
});