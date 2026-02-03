#!/usr/bin/env python3
"""
MilkV-Duo PCB仿真系统 - 启动脚本
"""

import os
import sys

# 添加backend目录到Python路径
backend_dir = os.path.join(os.path.dirname(__file__), 'backend')
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from backend.app import app, socketio

if __name__ == '__main__':
    print("🚀 启动 MilkV-Duo PCB仿真系统...")
    print("📁 项目根目录:", os.path.dirname(__file__))
    print("🌐 访问地址: http://192.168.188.129:5000")
    
    socketio.run(
        app,
        host='0.0.0.0',
        port=5000,
        debug=True,
        use_reloader=True
    )
