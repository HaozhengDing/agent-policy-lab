"""P02 public task contracts and starting files. No private answers in this module."""
SPECS = {
'CL1':'''给库存导出 CLI 增加格式、日志、帮助和主题开关，保留默认文本格式和名称过滤行为。入口 solve(p)，p 含 argv 字符串列表、tty 布尔值和 rows 原序 [名称字符串, 整数数量] 列表。只返回对象，不读命令行。
逐个参数解析，可交错。--format 为 text/csv/jsonl，--log 为 quiet/info/debug，--theme 为 auto/light/dark。默认分别 text、info、auto。均支持 --key=value 或 --key value。重复的合法取最后一个。独立标志 -h、--help、--no-color 无参数。裸 -- 后全部是位置参数。其他以 - 开头的参数均非法，空字符串可作位置参数。分开给值时下一个以 - 开头视为本选项缺值。第一个未知、附值于标志、缺值或非法值返回 {"code":2,"error":出错参数在第一个等号前的部分}。即使有帮助也先检查错误。合法帮助仅返回 {"code":0,"help":["format","log","theme","help","no-color"]}。
正常返回 {"code":0,"out":字符串,"logs":字符串数组,"theme":字符串}。位置参数是名称精确匹配白名单，无则全选。重复参数不复制行，原始重复行保留。文本每行 名称=数量，csv 用 csv.writer 标准逗号及最小引号、表头 name,qty，jsonl 每行 {"name":名称,"qty":数量}，键顺序固定，无多余空格，保留非 ASCII。每条记录及表头以 LF 结束，空集仅 csv 有表头。quiet 日志为空，info 为 [行数字符串]，debug 为 [格式,行数字符串]，数量不含表头。非 tty 或 --no-color 则主题为 none，其他 auto 为 dark。''',
'CL2':'''扩展四个批量格式器。solve(p) 接收 [类别,x,y] 三元组数组，按原序返回字符串数组，任一单项非法则该项为 null，其他项继续。测试中 x,y 均按以下基本类型提供。字符按 Unicode 码点算。
date: x 是仅含 ASCII 的严格 YYYY-MM-DDTHH:MMZ 字符串，要求实际公历时间合法。y 是 [-840,840] 内任意整数分钟偏移，返回调整后的 ISO 日期 YYYY-MM-DD，溢出无效。
bytes: x 为 0 到 10^15 整数字节数，y 为 SI 或 IEC，分别用 1000 进制 B/kB/MB/GB 或 1024 进制 B/KiB/MiB/GiB。B 原样整数，其他保留一位小数和千分位逗号。若显示值进位到下一单位则用原值重算，最高单位不再进位。数字和单位间一个空格。
money: x 为带可选正负号的十进制字符串，整数部分至少一个 ASCII 数字，可选小数点后至少一位数字，合计至多 18 位，无指数和空格。y 为 USD、CNY 或 JPY，返回 币种 空格 金额，金额有千分位逗号，JPY 0 位小数，其余固定 2 位。bytes 和 money 一律精确十进制四舍六入五成双，舍入到零要去负号。
label: x 字符串，y 非负整数上限。压缩连续空白成一个空格、去首尾空白，超长时仅保留前 y-1 个字符再加单个省略号 …，上限 0 返回空串。其他类别非法。''',
'CH1':'''完善配置解析器。solve(p) 的 p 含 profiles 对象和 targets 名称数组。每个 profile 可有 parents 名称数组、values 对象，均缺省为空。对每个目标独立求值并按原序返回列表。成功元素为 {"ok":最终对象}。
每个父项先从空对象独立完整解析，按 parents 从左到右将父项最终结果递归合并，再合并自身 values。标量、数组和 null 整体替换，普通对象逐键深合并，目标旧值不是对象时当空对象。恰好只有一个键 $delete 且值为布尔 true 的对象，作为某个键的值时表示移除该键，键不存在也不留标志。数组内容始终作为数据复制。父项删除标志已消费，不传播给兄弟。注意 true 与数字 1 的区别。不得修改输入或在目标间串值。
沿父项声明顺序深度优先，首次遇到未定义名返回 {"error":"missing","path":[从目标到缺失名的完整路径]}，首次构成环则 {"error":"cycle","path":[本路径第一次出现重复名称处到再次出现它为止]}，路径首尾相同。共享祖先不算环。失败不影响其他目标。配置最多 40 个节点，深度小于 30，无需处理非规范输入。''',
'CH2':'''升级单币种订单状态机。输入为按到达顺序排列的事件数组，每行为 [事件ID,订单ID,操作,整数分]。solve(p) 返回 {"ledger":[[订单ID,状态,净收,待收],...],"net":所有净收合计,"errors":[失败行的零起始下标,...]}。账本按订单ID字符串升序。失败不改变账本。事件ID全局幂等，第一次出现即消费，包括失败，后续重复完全忽略。
open 仅能对不存在订单以正额创建；存在的订单即使撤销也不得再开。其他操作只能用于存在且未撤销订单。pay 传正额，可分次，但累计支付总额不得超过建单总额（退货不恢复可付额度）。return 传正额，不超过当前净收。cancel 仅金额为 0 且净收为 0 才能撤销。未知操作失败。净收为累计支付减累计退货。待收为总额减累计支付，已撤销则为 0。
按优先级确定状态：已撤销 void；有过退货且净收为 0 则 returned，有过退货且仍有净收则 partial_returned；从未付款 open；付足 paid；其他 partial。保留所有成功建立的订单。''',
'DL1':'''按指定月份汇总四个独立区域。输入 {"month":"YYYY-MM","regions":[[区域名,固定UTC偏移分钟,行列表],...]}，行是 [单号,版本整数,时间UTC,数量,单价,单位,是否撤销]。时间是 YYYY-MM-DDTHH:MM，单价是精确十进制字符串，数量为带符号整数。每区独立按单号取最高版本，版本无并列，再排除撤销并按偏移后的当地月份过滤。不要在选版本前过滤。每行单位 piece 或 box，一箱十二件。单价按原单位计，数量乘单价再乘100逐行取整到分，正负半分都远离零，再汇总。返回 [区域名,有效行数,件数,金额分] 数组，按区域名字符串升序，空区也要有零行。''',
'DL2':'''输入 dbs 是四个区域名映射到独立、只读 sqlite3.Connection 的字典。每个库只有 orders(id INTEGER PRIMARY KEY,customer TEXT,day TEXT,amount INTEGER,state TEXT)，ISO 日期字符串，amount 可空，非空为非负整数。solve(dbs) 要返回 {区域名:[第一组行,第二组行]}。每组行均为数组的数组。可用只读 SQL 及 Python，不能改库、关闭连接或跨区混算。题面样例用每个区域的原始五列行数组表达输入，正式运行已建好连接。
第一组：只保留 customer 非 NULL（空字符串有效）且 state 为 paid 或 return 的行。金额空当 0，paid 计正值，return 计负值，求每人合计，输出所有并列最高者 [customer,净额]，即使全为负也选，没人则空。第二组：先仅取 customer 非 NULL 且金额非 NULL 的 paid 行，按每人 day 升序、同日按整数 id 升序。每人只输出第一条金额严格高于本人紧邻上一条保留行的记录 [customer,该日,差额]，没有则略过。两组都按 customer Unicode 字典升序。''',
'DH1':'''合并订单、支付、退款、汇率。输入含 orders 行 [订单ID,版本,币种,撤销]，payments 行 [支付ID,版本,订单ID,交易日,外币最小单位整数金额,撤销]，refunds 行 [退款ID,版本,支付ID,交易日,外币最小单位整数金额,撤销]，rates 行 [币种,生效日,十进制字符串汇率]。日期 YYYY-MM-DD，版本为整数。各表内同一 ID 只看最高版本，无并列；先取版本再去撤销。每笔有效支付须关联有效订单。每笔有效退款须关联有效支付及其有效订单，其他静默丢弃。多笔支付、退款各自仅核算一次，不额外检查额度。
按订单的最终币种，对支付和退款分别按自身交易日选该日或之前最近的汇率（同币种同日唯一，CNY 恒为1）。逐笔按整数金额乘汇率四舍五入到整数分，恰好半分远离零。某笔无汇率则排除并在 missing 记 P:支付ID 或 R:退款ID，不影响其他笔，包括相关退款。输出 {"months":[[月,收分,退分,净分],...],"missing":[...]}。有可折算交易就列出月份 YYYY-MM，即使金额为 0，按月升序，净分为收减退。missing 字符串升序。''',
'DH2':'''给定整数时间 snapshot（起始快照）、end、stock 仓库库存字典和 events。事件行 [ID,版本,时间,操作,源仓,目的仓,整数数量,撤销]。同一事件 ID 的版本整数互不相同。先取最高版本，再去撤销，仅处理 snapshot < 时间 <= end，按时间升序，同刻按 ID 字符串升序。以快照为准，合法的操作按序即时生效。
move 从源仓转给目的仓，sale 从源仓发货，in 在源仓入库，count 把源仓库存覆盖成数量。除 move 外忽略目的仓。错误优先级：源仓不存在、move 目的仓不存在或与源仓相同为 site；数量负或非 count 的零为 qty；sale 或 move 库存不足为 short。错误行不改变任何仓，各记一次。输入只含四种操作。返回 {"stock":[[仓名,库存],...],"issues":[[ID,错误码],...]}，仓按名字典序含所有原仓，问题按处理次序。'''
}

START = {
'CL1': '''def solve(p):
    rows=[r for r in p['rows'] if not p['argv'] or r[0] in p['argv']]
    return {'code':0,'out':''.join(n+'='+str(q)+'\\n' for n,q in rows),
            'logs':[str(len(rows))],'theme':'dark' if p['tty'] else 'none'}''',
'CL2': '''def solve(p):
    return [' '.join(x.split()) if op=='label' else None for op,x,y in p]''',
'CH1': '''def solve(p):
    return [{'ok':p['profiles'].get(k,{}).get('values',{})} for k in p['targets']]''',
'CH2': '''def solve(p):
    return {'ledger':[[o,'open',0,n] for _,o,a,n in p if a=='open'],'net':0,'errors':[]}''',
'DL1': '''def solve(p):
    return [[name,0,0,0] for name,offset,rows in sorted(p['regions'])]''',
'DL2': '''def solve(dbs):
    return {k:[[],[]] for k in dbs}''',
'DH1': '''def solve(p):
    return {'months':[],'missing':[]}''',
'DH2': '''def solve(p):
    return {'stock':sorted(p['stock'].items()),'issues':[]}'''
}
