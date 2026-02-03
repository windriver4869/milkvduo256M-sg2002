from flask import Flask, render_template, send_from_directory,request, jsonify
from flask_socketio import SocketIO, emit
import threading
import subprocess
import os
import time
import select
import json
import tempfile
from datetime import datetime
from telnetlib import Telnet

# 1. 计算项目根目录（backend的上一级目录）
current_dir = os.path.dirname(os.path.abspath(__file__))  # backend目录路径
project_root = os.path.join(current_dir, '..')  # 项目根目录（milkv-pcb-simulator）

# 2. 明确指定模板目录和静态文件目录（指向frontend下的对应文件夹）
template_dir = os.path.join(project_root, 'frontend', 'templates')
static_dir = os.path.join(project_root, 'frontend','static')

# 3. 创建Flask实例时传入路径
app = Flask(__name__,
            template_folder=template_dir,
            static_folder=static_dir,
            static_url_path='/static')
app.config['SECRET_KEY'] = 'secret!'
socketio = SocketIO(app, cors_allowed_origins="*")

class MilkVDuoGPIO:
    """MilkV Duo GPIO模拟器"""
    
    def __init__(self):
        self.base_address = 0x03020000  
        self.gpio_direction = 0x03020004
        # GPIO状态: 0-27, 每个GPIO包含: mode, value, pull, function
        self.gpio_states = {}
        self.pin_functions = {}
        self.connections = {}  # 引脚连接关系
        self.is_running = False
        
        self.boot_start_time = None
        self.boot_complete = False
        
        self.init_gpio_states()
        self.init_pin_functions()
        self.init_internal_connections()
    
    def init_gpio_states(self):
        """初始化所有GPIO状态"""
        for i in range(28):  # GPIO0-27
            self.gpio_states[f'GP{i}'] = {
                'mode': 'INPUT',  # INPUT/OUTPUT
                'value': 'LOW',   # HIGH/LOW
                'pull': 'NONE',   # NONE/UP/DOWN
                'function': 'GPIO'
            }
        
        # 设置一些特殊引脚的初始状态
        self.gpio_states['GP25']['value'] = 'HIGH'  # 板载LED
        self.gpio_states['GP12']['mode'] = 'INPUT'  # 按钮引脚
        self.gpio_states['GP12']['pull'] = 'UP'     # 上拉
        self.gpio_states['GP13']['mode'] = 'OUTPUT' # LED引脚
    
    def init_pin_functions(self):
        """初始化引脚功能映射"""
        # GPIO功能映射
        self.pin_functions = {
            'GP0': {'primary': 'I2C0_SDA', 'secondary': 'GPIO'},
            'GP1': {'primary': 'I2C0_SCL', 'secondary': 'GPIO'},
            'GP2': {'primary': 'UART1_TX', 'secondary': 'GPIO'},
            'GP3': {'primary': 'UART1_RX', 'secondary': 'GPIO'},
            'GP4': {'primary': 'SPI1_CS', 'secondary': 'GPIO'},
            'GP5': {'primary': 'SPI1_CLK', 'secondary': 'GPIO'},
            'GP6': {'primary': 'SPI1_MOSI', 'secondary': 'GPIO'},
            'GP7': {'primary': 'SPI1_MISO', 'secondary': 'GPIO'},
            'GP8': {'primary': 'PWM0', 'secondary': 'GPIO'},
            'GP9': {'primary': 'PWM1', 'secondary': 'GPIO'},
            'GP10': {'primary': 'UART0_TX', 'secondary': 'GPIO'},
            'GP11': {'primary': 'UART0_RX', 'secondary': 'GPIO'},
            'GP12': {'primary': 'GPIO', 'secondary': 'BUTTON'},  # 用户按钮
            'GP13': {'primary': 'GPIO', 'secondary': 'LED'},     # 用户LED
            'GP14': {'primary': 'I2C1_SDA', 'secondary': 'GPIO'},
            'GP15': {'primary': 'I2C1_SCL', 'secondary': 'GPIO'},
            'GP16': {'primary': 'ADC0', 'secondary': 'GPIO'},
            'GP17': {'primary': 'ADC1', 'secondary': 'GPIO'},
            'GP18': {'primary': 'PWM2', 'secondary': 'GPIO'},
            'GP19': {'primary': 'PWM3', 'secondary': 'GPIO'},
            'GP20': {'primary': 'UART2_TX', 'secondary': 'GPIO'},
            'GP21': {'primary': 'UART2_RX', 'secondary': 'GPIO'},
            'GP22': {'primary': 'SPI0_CS', 'secondary': 'GPIO'},
            'GP23': {'primary': 'SPI0_CLK', 'secondary': 'GPIO'},
            'GP24': {'primary': 'SPI0_MOSI', 'secondary': 'GPIO'},
            'GP25': {'primary': 'GPIO', 'secondary': 'BOARD_LED'},  # 板载LED
            'GP26': {'primary': 'ADC2', 'secondary': 'GPIO'},
            'GP27': {'primary': 'ADC3', 'secondary': 'GPIO'}
        }
    
    def init_internal_connections(self):
        """初始化内部连接关系"""
        # 定义GPIO之间的内部连接逻辑
        self.connections = {
            # 按钮GP12按下时影响LED GP13
            'GP12': {
                'trigger': 'FALLING',  # 当GP12从HIGH变为LOW时触发（按钮按下）
                'targets': [
                    {'pin': 'GP13', 'action': 'SET_HIGH'}  # 设置GP13为HIGH
                ]
            },
            'GP12_RELEASE': {
                'trigger': 'RISING',  # 当GP12从LOW变为HIGH时触发（按钮释放）
                'targets': [
                    {'pin': 'GP13', 'action': 'SET_LOW'}   # 设置GP13为LOW
                ]
            },
            # 板载LED闪烁控制
            'GP25_TIMER': {
                'trigger': 'TIMER',
                'interval': 1.0,  # 1秒间隔
                'targets': [
                    {'pin': 'GP25', 'action': 'TOGGLE'}  # 切换GP25状态
                ]
            }
        }
        
        # 启动定时器任务
        self.start_timer_tasks()
    
    def start_timer_tasks(self):
        """启动定时器任务"""
        def gp25_timer():
            boot_phase_duration = 10  # 启动阶段持续10秒
            blink_interval = 0.5      # 闪烁间隔0.5秒
            last_blink_time = 0
            
            while True:
                current_time = time.time()
                
                if self.is_running:
                    # 如果是第一次启动，记录启动时间
                    if self.boot_start_time is None:
                        self.boot_start_time = current_time
                        print(f"🚀 系统启动开始，将在{boot_phase_duration}秒后完成")
                    
                    # 计算已经启动的时间
                    elapsed_time = current_time - self.boot_start_time
                    
                    if not self.boot_complete:
                        # 启动阶段：LED闪烁
                        if current_time - last_blink_time >= blink_interval:
                            self.toggle_gpio('GP25')
                            last_blink_time = current_time
                            
                            # 检查是否完成启动
                            if elapsed_time >= boot_phase_duration:
                                self.boot_complete = True
                                self.set_gpio_value('GP25', 'HIGH')  # 启动完成，LED常亮
                                print("✅ 系统启动完成，板载LED常亮")
                                socketio.emit('system_log', {
                                    'message': '✅ 系统启动完成 - 板载LED常亮',
                                    'timestamp': datetime.now().isoformat()
                                })
                    else:
                        # 运行阶段：LED保持常亮（HIGH）
                        # 这里不需要做任何事情，因为启动完成后已经设置为HIGH
                        pass
                else:
                    # 模拟未运行：LED熄灭
                    if self.gpio_states['GP25']['value'] != 'LOW':
                        self.set_gpio_value('GP25', 'LOW')
                    # 重置启动状态
                    self.boot_complete = False
                    self.boot_start_time = None
                
                time.sleep(0.1)  # 降低CPU使用率
        
        timer_thread = threading.Thread(target=gp25_timer)
        timer_thread.daemon = True
        timer_thread.start()

    def set_gpio_value(self, pin, value):
        """设置GPIO值并触发相关连接"""
        if pin not in self.gpio_states:
            return False
        
        old_value = self.gpio_states[pin]['value']
        self.gpio_states[pin]['value'] = value
        
        # 触发连接逻辑
        self.trigger_connections(pin, old_value, value)
        
        # 发送状态更新到前端
        socketio.emit('hardware_state_update', {
            'type': 'gpio',
            'pin': pin,
            'state': value,
            'timestamp': datetime.now().isoformat()
        })
        return True
    
    def toggle_gpio(self, pin):
        """切换GPIO状态"""
        if pin in self.gpio_states:
            current = self.gpio_states[pin]['value']
            new_value = 'LOW' if current == 'HIGH' else 'HIGH'
            self.set_gpio_value(pin, new_value)
    
    def trigger_connections(self, source_pin, old_value, new_value):
        """触发引脚连接逻辑"""
        # 检查直接连接
        if source_pin in self.connections:
            conn = self.connections[source_pin]
            if self.check_trigger(conn['trigger'], old_value, new_value):
                self.execute_actions(conn['targets'], source_pin)
        
        # 检查特殊连接（如释放事件）
        release_key = f"{source_pin}_RELEASE"
        if release_key in self.connections:
            conn = self.connections[release_key]
            if self.check_trigger(conn['trigger'], old_value, new_value):
                self.execute_actions(conn['targets'], source_pin)
    
    def check_trigger(self, trigger, old_value, new_value):
        """检查触发条件"""
        if trigger == 'LOW':
            return new_value == 'LOW'
        elif trigger == 'HIGH':
            return new_value == 'HIGH'
        elif trigger == 'CHANGE':
            return old_value != new_value
        elif trigger == 'RISING':
            return old_value == 'LOW' and new_value == 'HIGH'
        elif trigger == 'FALLING':
            return old_value == 'HIGH' and new_value == 'LOW'
        return False
    
    def execute_actions(self, targets, source_pin):
        """执行目标动作"""
        for target in targets:
            pin = target['pin']
            action = target['action']
            
            if action == 'SET_HIGH':
                self.set_gpio_value(pin, 'HIGH')
            elif action == 'SET_LOW':
                self.set_gpio_value(pin, 'LOW')
            elif action == 'TOGGLE':
                self.toggle_gpio(pin)
    
    def get_gpio_state(self, pin):
        """获取GPIO状态"""
        return self.gpio_states.get(pin, {})
    
    def get_all_gpio_states(self):
        """获取所有GPIO状态"""
        return self.gpio_states

class QEMUManager:
    def __init__(self):
        self.qemu_process = None
        self.running = False
        self.simulation_mode = False
        self.boot_complete = False
        self.user_code_ready = False
        self.last_toggle_time = None
        self.input_pipe = "/tmp/qemu.in"
        self.output_pipe = "/tmp/qemu.out"

    def stop_qemu(self):
        """停止QEMU进程"""
        if self.qemu_process:
            try:
                self.qemu_process.terminate()
                self.qemu_process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.qemu_process.kill()
            except Exception as e:
                print(f"停止QEMU时出错: {e}")
        
        self.running = False
        self.boot_complete = False
        self.user_code_ready = False
        print("QEMU进程已停止")

    def start_qemu(self):
        """启动QEMU模拟器"""
        try:
            # 重置启动状态
            self.boot_complete = False
            self.user_code_ready = False
        
            qemu_path = "/usr/bin/qemu-system-riscv64"
            env = os.environ.copy()
            env['LD_LIBRARY_PATH'] = '/lib/x86_64-linux-gnu:/usr/lib/x86_64-linux-gnu'
        
            project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
            firmware_path = os.path.join(project_root, "qemu", "firmware", "riscv_kernel.bin")
            if not os.path.exists(firmware_path):
                print(f"❌ 固件文件不存在: {firmware_path}")
                # 使用模拟模式
                self.running = True
                self.simulation_mode = True
                self.boot_complete = True
            
                socketio.emit('boot_status', {
                    'status': 'simulation',
                    'message': '使用模拟模式 - 固件未找到'
                })
                return
        
            print(f"✅ 找到固件: {firmware_path}")
        
            # 启动QEMU进程 - 纯RISC-V配置
            self.qemu_process = subprocess.Popen(
                [qemu_path,
                 '-M', 'virt',                    # RISC-V虚拟平台
                 '-cpu', 'rv64',                  # RISC-V 64位CPU
                 '-smp', '1',                     # 单核
                 '-m', '256M',                    # 256MB内存
                 '-nographic',                    # 无图形界面
                 '-kernel', firmware_path,        # 内核文件
                 '-d', 'guest_errors,unimp', # 显示未实现设备的访问
                 '-trace', 'memory_region_ops_write', # 追踪所有内存写入动作
                 '-serial', 'stdio',              # 串口输出到标准IO
                 '-monitor', 'none',              # 禁用监控器
                 '-net', 'none'],                 # 无网络
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                stdin=subprocess.PIPE,
                text=True,
                bufsize=1,
                universal_newlines=True,
                env=env
            )
        
            self.running = True
            print("✅ QEMU RISC-V启动成功")
        
            # 启动QEMU输出监听线程
            threading.Thread(target=self.monitor_qemu_output, daemon=True).start()
        
            # 发送启动状态到前端
            socketio.emit('boot_status', {
                'status': 'starting',
                'message': 'RISC-V系统启动中...'
            })
        
        except Exception as e:
            print(f"❌ 启动QEMU失败: {e}")
            # 即使QEMU失败，也设置运行标志，使用模拟模式
            self.running = True
            self.simulation_mode = True
            self.boot_complete = True
        
            socketio.emit('boot_status', {
                'status': 'simulation',
                'message': '使用模拟模式 - QEMU启动失败'
            })

    def monitor_qemu_output(self):
        """这才是真正能读到数据的监听函数"""
        print("📢 监听线程已激活，正在捕捉 QEMU MMIO 信号...")
        while self.running and self.qemu_process:
            try:
                line = self.qemu_process.stdout.readline()          
                if line:
                    self.parse_hardware_state(line)
                else:
                    if self.qemu_process.poll() is not None:        
                        break
            except Exception as e:
                print(f"监听循环出错: {e}")
                break	    

    def parse_hardware_state(self, output_line):
        """解析 QEMU 原生的 mmio_write 日志"""
        line = output_line.strip()
    
        if "03020000" in line and "write" in line.lower():
            try:
             # 提取等号后面的数值
                value_str = line.split("=")[-1].strip().replace("0x", "")
                value = int(value_str, 16)
            
            # 逻辑判定
                gp13 = "HIGH" if (value & (1 << 13)) else "LOW"
                gp25 = "HIGH" if (value & (1 << 25)) else "LOW"
            
            # 广播给前端
                self._update_ui('GP13', gp13)
                self._update_ui('GP25', gp25)
            except:
                pass
    
    def _update_ui(self, pin, state):
        """辅助函数：检查状态并推送 SocketIO"""
    # 只有当新状态和当前模拟器记录的状态不同时，才发送更新，防止刷新过快
        current_state = pcb_sim.gpio_simulator.get_gpio_state(pin)['value']
        if state != current_state:
            pcb_sim.gpio_simulator.set_gpio_value(pin, state)
            socketio.emit('hardware_state_update', {
                'type': 'gpio',
                'pin': pin,
                'state': state,
                'timestamp': datetime.now().isoformat()
            })
    
    def set_user_code_ready(self):
        """设置用户代码就绪"""
        self.user_code_ready = True
        
        # 如果系统已经启动完成，立即运行用户代码
        if self.boot_complete:
            self.run_user_code()
        else:
            socketio.emit('boot_status', {
                'status': 'waiting_boot',
                'message': '用户代码已就绪，等待系统启动完成...'
            })
    
    def run_user_code(self):
        """运行用户代码"""
        print("开始运行用户代码...")
        
        socketio.emit('boot_status', {
            'status': 'running_user_code',
            'message': '正在运行用户代码...'
        })
        print(f"GP25 状态: {gp25_state}")
        print(f"GP13 状态: {gp13_state}")
        # 模拟用户代码运行
        socketio.emit('system_log', {
            'message': '🚀 开始执行用户编写的LED闪烁程序',
            'timestamp': datetime.now().isoformat()
        })
    
    def send_to_qemu(self, command):
        """发送命令到QEMU"""
        try:
            if self.qemu_process and self.qemu_process.stdin:
                self.qemu_process.stdin.write(command + '\n')
                self.qemu_process.stdin.flush()
                print(f"发送到QEMU: {command}")
                return True
        except Exception as e:
            print(f"发送命令到QEMU失败: {e}")
        return False
    def _emit_gpio(self, pin, state):
        """封装 Socket 发送逻辑"""
    # 只有状态变化才发送，避免卡顿
        if state != pcb_sim.gpio_simulator.get_gpio_state(pin)['value']:
            pcb_sim.gpio_simulator.set_gpio_value(pin, state)
            socketio.emit('hardware_state_update', {
                'type': 'gpio',
                'pin': pin,
                'state': state
            })
@app.route('/api/compile', methods=['POST'])
def compile_user_code():
    """编译用户代码"""
    try:
        data = request.get_json()
        
        # 获取项目根目录
        project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        
        # 保存用户代码到文件
        user_code_path = os.path.join(project_root, "examples", "led_blink.c")
        examples_dir = os.path.dirname(user_code_path)
        
        # 确保examples目录存在
        os.makedirs(examples_dir, exist_ok=True)
        
        with open(user_code_path, 'w') as f:
            f.write(data.get('code', ''))
        
        print(f"✅ 用户代码已保存到: {user_code_path}")
        
        # 创建构建目录
        build_dir = os.path.join(project_root, "build")
        os.makedirs(build_dir, exist_ok=True)
        
        # 创建固件目录
        firmware_dir = os.path.join(project_root, "qemu", "firmware")
        os.makedirs(firmware_dir, exist_ok=True)
        
        # 使用 RISC-V 工具链编译
        result = subprocess.run([
            'riscv64-unknown-elf-gcc',
            '-march=rv64i',
            '-mabi=lp64',
            '-nostartfiles',
            '-nostdlib',
            '-ffreestanding',
            '-Ttext=0x80000000',
            '-Os',
            '-o', os.path.join(build_dir, 'user_code.elf'),
            user_code_path
        ], capture_output=True, text=True, cwd=project_root)
        
        if result.returncode == 0:
            print("✅ 编译成功，生成二进制文件...")
            
            # 生成二进制文件
            result2 = subprocess.run([
                'riscv64-unknown-elf-objcopy',
                '-O', 'binary',
                os.path.join(build_dir, 'user_code.elf'),
                os.path.join(firmware_dir, 'riscv_kernel.bin')
            ], capture_output=True, text=True, cwd=project_root)
            
            if result2.returncode == 0:
                return jsonify({
                    'success': True,
                    'message': '用户代码编译成功'
                })
            else:
                return jsonify({
                    'success': False,
                    'message': '生成二进制文件失败',
                    'error': result2.stderr
                })
        else:
            print(f"❌ 编译失败: {result.stderr}")
            return jsonify({
                'success': False,
                'message': '编译失败',
                'error': result.stderr
            })
            
    except Exception as e:
        print(f"❌ 编译异常: {str(e)}")
        return jsonify({
            'success': False,
            'message': f'编译错误: {str(e)}'
        })
        
@app.route('/api/run', methods=['POST'])
def run_user_code():
    try:
        # 检查固件是否存在
        project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        firmware_path = os.path.join(project_root, "qemu", "firmware", "riscv_kernel.bin")
        if not os.path.exists(firmware_path):
            return jsonify({
                'success': False,
                'message': '固件文件不存在，请先编译代码'
            })
        
        # 重启QEMU运行用户代码
        if pcb_sim.qemu_manager.running:
            pcb_sim.qemu_manager.stop_qemu()
        
        # 添加延迟确保QEMU完全停止
        import time
        time.sleep(1)
        
        pcb_sim.qemu_manager.start_qemu()
        
        return jsonify({
            'success': True,
            'message': '用户代码开始运行'
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'message': f'运行错误: {str(e)}'
        })
        
class FirmwareManager:
    def __init__(self):
        self.firmware_dir = "qemu/firmware"
        self.shared_dir = "qemu/shared"
        self.current_firmware = None
        self.user_code = None
        self.user_code_compiled = False
        
        # 初始化目录
        os.makedirs(self.firmware_dir, exist_ok=True)
        os.makedirs(self.shared_dir, exist_ok=True)
    
    def set_user_code(self, code):
        """设置用户代码"""
        self.user_code = code
        self.user_code_compiled = False
        

    def compile_user_code(self):
        """编译用户代码"""
        if not self.user_code:
            return False, "没有用户代码"
        
        try:
            # 保存用户代码
            user_code_path = os.path.join(self.shared_dir, "led_blink.c")
            with open(user_code_path, 'w') as f:
                f.write(self.user_code)
            output_file = os.path.join(self.shared_dir, 'led_blink.elf')
            compile_command = [
            'riscv64-unknown-elf-gcc',
            '-o', output_file,
            user_code_path
            ]
            result = subprocess.run(compile_command, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        
            if result.returncode != 0:
                return False, f"编译失败: {result.stderr.decode()}"
        
            return True, "编译成功！生成 ELF 文件"
    
        except Exception as e:
            return False, f"编译过程中发生错误: {str(e)}"
 
    def compile_code(self, source_code, filename="led_blink.c"):
        """编译用户代码"""
        try:
            # 保存源代码到共享目录
            source_path = os.path.join(self.shared_dir, filename)
            with open(source_path, 'w') as f:
                f.write(source_code)
            
            # 调用编译脚本
            result = subprocess.run(
                ['./c.sh', source_path],
                capture_output=True,
                text=True,
                cwd=os.path.dirname(os.path.abspath(__file__)) + '/..'
            )
            
            if result.returncode == 0:
                # 检查是否生成了内核文件
                kernel_file = os.path.join(self.firmware_dir, "riscv_kernel.bin")
                if os.path.exists(kernel_file):
                    return True, "编译成功", result.stdout
                else:
                    return False, "编译失败：未生成内核文件", result.stderr
            else:
                return False, "编译失败", result.stderr
                
        except Exception as e:
            return False, f"编译异常：{str(e)}", ""
    
@app.route('/api/save_code', methods=['POST'])
def save_code():
    """保存代码到服务器文件"""
    try:
        data = request.get_json()
        code = data.get('code', '')
        filename = data.get('filename', 'led_blink.c')
        
        if not code:
            return jsonify({'success': False, 'message': '代码不能为空'})
        
        file_path = os.path.join(EXAMPLES_DIR, filename)
        
        # 保存代码到文件
        with open(file_path, 'w', encoding='utf-8') as f:
            f.write(code)
        
        print(f"✅ 代码已保存到: {file_path}")
        return jsonify({
            'success': True, 
            'message': f'代码已保存到 {filename}'
        })
            
    except Exception as e:
        print(f"❌ 保存代码失败: {str(e)}")
        return jsonify({
            'success': False,
            'message': f'保存失败: {str(e)}'
        })
    
    def run_user_code(self):
        """运行用户代码"""
        if not self.user_code_compiled:
            return False, "请先编译用户代码"
        
        try:
            # 设置用户代码就绪
            pcb_sim.qemu_manager.set_user_code_ready()
            elf_file = os.path.join(self.shared_dir, 'user_code.elf')
            run_command = [
            'qemu-riscv64',  # 使用 QEMU RISC-V 仿真器
            elf_file
            ]
        
            result = subprocess.run(run_command, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        
            if result.returncode != 0:
                return False, f"运行失败: {result.stderr.decode()}"
        
            return True, "程序运行成功！"
    
        except Exception as e:
            return False, f"运行过程中发生错误: {str(e)}"

class PCBSimulator:
    def __init__(self):
        self.components = self.load_pcb_components()
        self.qemu_manager = QEMUManager()
        self.gpio_simulator = MilkVDuoGPIO()

        
    def load_pcb_components(self):
        return {
            'cv1800b': {'type': 'ic', 'pins': 256, 'position': [100, 100], 'state': 'off'},
            'gpio_header': {'type': 'connector', 'pins': 26, 'position': [300, 100]},
            'led1': {'type': 'led', 'pin': '13', 'position': [120, 430], 'state': 'off'},
            'button1': {'type': 'button', 'pin': '12', 'position': [120, 405], 'state': 'released'}
        }
    
    def handle_component_interaction(self, component_id, action):
        """处理PCB元件的交互，并发送到QEMU"""
        component = self.components.get(component_id)
        if not component:
            return {'error': 'Component not found'}
        
        if component['type'] == 'button':
            # 按钮按下/释放
            if action == 'press':
                # 更新GPIO模拟器状态
                self.gpio_simulator.set_gpio_value(f"GP{component['pin']}", 'LOW')
                # 发送GPIO电平变化到QEMU
                command = f"GPIO:{component['pin']}:LOW"
                self.qemu_manager.send_to_qemu(command)
                component['state'] = 'pressed'
                
            elif action == 'release':
                # 更新GPIO模拟器状态
                self.gpio_simulator.set_gpio_value(f"GP{component['pin']}", 'HIGH')
                command = f"GPIO:{component['pin']}:HIGH" 
                self.qemu_manager.send_to_qemu(command)
                component['state'] = 'released'
        
        elif component['type'] == 'led':
            # LED状态更新（由QEMU反馈）
            component['state'] = action
        
        return {
            'component': component_id,
            'state': component['state'],
            'type': component['type']
        }

@app.route('/')
def index():
    return render_template('pcb_schematic.html')

@app.route('/api/health')
def health_check():
    """健康检查"""
    return jsonify({
        'status': 'healthy',
        'service': 'MilkV Duo GPIO Simulator',
        'timestamp': datetime.now().isoformat()
    })

@app.route('/api/gpio/states')
def get_gpio_states():
    """获取所有GPIO状态"""
    return jsonify(pcb_sim.gpio_simulator.get_all_gpio_states())

@app.route('/api/gpio/<pin>/<state>', methods=['POST'])
def set_gpio_state(pin, state):
    """设置GPIO状态"""
    if state not in ['HIGH', 'LOW']:
        return jsonify({'status': 'error', 'message': 'Invalid state'})
    
    success = pcb_sim.gpio_simulator.set_gpio_value(pin, state)
    
    if success:
        # 发送到QEMU
        pin_number = pin.replace('GP', '')
        pcb_sim.qemu_manager.send_to_qemu(f"GPIO:{pin_number}:{state}")
        
        # 广播状态更新
        socketio.emit('hardware_state_update', {
            'type': 'gpio',
            'pin': pin,
            'state': state,
            'timestamp': datetime.now().isoformat()
        })
        
        return jsonify({'status': 'success', 'pin': pin, 'state': state})
    else:
        return jsonify({'status': 'error', 'message': 'Invalid pin'})

@app.route('/api/gpio/<pin>/toggle', methods=['POST'])
def toggle_gpio_state(pin):
    """切换GPIO状态"""
    pcb_sim.gpio_simulator.toggle_gpio(pin)
    new_state = pcb_sim.gpio_simulator.get_gpio_state(pin)['value']
    
    # 发送到QEMU
    pin_number = pin.replace('GP', '')
    pcb_sim.qemu_manager.send_to_qemu(f"GPIO:{pin_number}:{new_state}")
    
    socketio.emit('hardware_state_update', {
        'type': 'gpio',
        'pin': pin,
        'state': new_state,
        'timestamp': datetime.now().isoformat()
    })
    
    return jsonify({'status': 'success', 'pin': pin, 'state': new_state})

@app.route('/api/compile_user_code', methods=['POST'])
def api_compile_user_code():
    """编译用户代码API"""
    data = request.get_json()
    source_code = data.get('code', '')
    
    # 设置用户代码
    firmware_manager.set_user_code(source_code)
    
    # 编译用户代码
    success, message = firmware_manager.compile_user_code()
    
    return jsonify({
        'success': success,
        'message': message
    })

@app.route('/api/run_user_code', methods=['POST'])
def api_run_user_code():
    """运行用户代码API"""
    success, message = firmware_manager.run_user_code()
    
    return jsonify({
        'success': success,
        'message': message
    })

EXAMPLES_DIR = os.path.join(project_root, 'examples')

@app.route('/examples/<path:filename>')
def serve_examples(filename):
    """提供项目根目录下examples文件夹的文件"""
    try:
        # 安全检查：防止路径遍历攻击
        if '..' in filename or filename.startswith('/'):
            return "文件未找到", 404
        
        file_path = os.path.join(EXAMPLES_DIR, filename)
        if not os.path.exists(file_path):
            print(f"文件不存在: {file_path}")
            return "文件未找到", 404
            
        return send_from_directory(EXAMPLES_DIR, filename)
    except Exception as e:
        print(f"提供示例文件错误: {e}")
        return "服务器错误", 500

@app.route('/api/examples/list')
def list_examples():
    """列出examples目录中的所有文件"""
    try:
        if not os.path.exists(EXAMPLES_DIR):
            return jsonify({'error': 'examples目录不存在'}), 404
        
        files = []
        for filename in os.listdir(EXAMPLES_DIR):
            file_path = os.path.join(EXAMPLES_DIR, filename)
            if os.path.isfile(file_path):
                files.append({
                    'name': filename,
                    'size': os.path.getsize(file_path),
                    'type': 'file'
                })
            elif os.path.isdir(file_path):
                files.append({
                    'name': filename,
                    'type': 'directory'
                })
        
        return jsonify({'files': files})
    except Exception as e:
        return jsonify({'error': f'列出文件失败: {str(e)}'}), 500

@socketio.on('connect')
def handle_connect():
    print("客户端连接成功")
    
    # 发送连接成功消息
    socketio.emit('system_log', {
        'message': '✅ 已连接到MilkV Duo GPIO模拟器',
        'timestamp': datetime.now().isoformat()
    })
    
    # 发送初始硬件状态
    socketio.emit('initial_state', pcb_sim.components)
    
    # 发送所有GPIO的初始状态
    for pin, state in pcb_sim.gpio_simulator.get_all_gpio_states().items():
        socketio.emit('hardware_state_update', {
            'type': 'gpio',
            'pin': pin,
            'state': state['value'],
            'mode': state['mode'],
            'function': pcb_sim.gpio_simulator.pin_functions[pin]['primary'],
            'timestamp': datetime.now().isoformat()
        })

@socketio.on('disconnect')
def handle_disconnect():
    print("客户端断开连接")

@socketio.on('component_interaction')
def handle_component_interaction(data):
    component_id = data['component']
    action = data['action']
    
    # 处理交互并更新状态
    response = pcb_sim.handle_component_interaction(component_id, action)
    
    # 广播状态更新
    socketio.emit('component_state_update', response)
    
    # 发送系统日志
    socketio.emit('system_log', {
        'message': f'🔧 组件交互: {component_id} {action}',
        'timestamp': datetime.now().isoformat()
    })

@socketio.on('start_simulation')
def handle_start_simulation():
    """客户端请求启动模拟"""
    print("启动QEMU模拟...")
    pcb_sim.qemu_manager.start_qemu()
    pcb_sim.gpio_simulator.is_running = True
    pcb_sim.gpio_simulator.boot_start_time = time.time()
    pcb_sim.gpio_simulator.boot_complete = False
    
    socketio.emit('simulation_status', {'status': 'started'})
    
    # 发送所有GPIO的初始状态
    for pin, state in pcb_sim.gpio_simulator.get_all_gpio_states().items():
        socketio.emit('hardware_state_update', {
            'type': 'gpio',
            'pin': pin,
            'state': state['value'],
            'mode': state['mode'],
            'function': pcb_sim.gpio_simulator.pin_functions[pin]['primary'],
            'timestamp': datetime.now().isoformat()
        })
    
    socketio.emit('system_log', {
        'message': '🚀 QEMU模拟器启动 - GPIO内部连接已激活',
        'timestamp': datetime.now().isoformat()
    })

@socketio.on('stop_simulation')
def handle_stop_simulation():
    """停止模拟"""
    pcb_sim.gpio_simulator.is_running = False
    socketio.emit('simulation_status', {'status': 'stopped'})
    
    socketio.emit('system_log', {
        'message': '🛑 模拟器已停止',
        'timestamp': datetime.now().isoformat()
    })

@socketio.on('reset_simulation')
def handle_reset_simulation():
    """重置模拟"""
    # 重新初始化GPIO状态
    pcb_sim.gpio_simulator.init_gpio_states()
    pcb_sim.gpio_simulator.is_running = False
    
    # 广播所有GPIO状态
    for pin, state in pcb_sim.gpio_simulator.get_all_gpio_states().items():
        socketio.emit('hardware_state_update', {
            'type': 'gpio',
            'pin': pin,
            'state': state['value'],
            'timestamp': datetime.now().isoformat()
        })
    
    socketio.emit('system_log', {
        'message': '🔄 GPIO状态已重置，模拟已停止',
        'timestamp': datetime.now().isoformat()
    })

@socketio.on('set_gpio_state')
def handle_set_gpio_state(data):
    """设置GPIO状态"""
    pin = data.get('pin')
    state = data.get('state')
    
    if pin and state in ['HIGH', 'LOW']:
        success = pcb_sim.gpio_simulator.set_gpio_value(pin, state)
        
        if success:
            # 发送到QEMU
            pin_number = pin.replace('GP', '')
            pcb_sim.qemu_manager.send_to_qemu(f"GPIO:{pin_number}:{state}")
            
            socketio.emit('system_log', {
                'message': f'🔧 设置 {pin} = {state}',
                'timestamp': datetime.now().isoformat()
            })

@socketio.on('set_gpio_mode')
def handle_set_gpio_mode(data):
    """设置GPIO模式"""
    pin = data.get('pin')
    mode = data.get('mode')
    
    if pin in pcb_sim.gpio_simulator.gpio_states and mode in ['INPUT', 'OUTPUT']:
        pcb_sim.gpio_simulator.gpio_states[pin]['mode'] = mode
        
        socketio.emit('system_log', {
            'message': f'🔧 {pin} 模式设置为 {mode}',
            'timestamp': datetime.now().isoformat()
        })
        
        socketio.emit('gpio_mode_update', {
            'pin': pin,
            'mode': mode
        })

# 初始化系统
firmware_manager = FirmwareManager()
pcb_sim = PCBSimulator()

if __name__ == '__main__':
    print("启动PCB原理图模拟器...")
    print("请在浏览器中访问: http://localhost:5000")
    socketio.run(app, host='0.0.0.0', port=5000, debug=True)
