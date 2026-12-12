import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve('src/i18n/locales')
const keys = {
  'Status monitor': ['Status monitor', '状态监控', '狀態監控', 'Surveillance de l’état', 'ステータス監視', 'Мониторинг состояния', 'Giám sát trạng thái'],
  'Loading monitoring data': ['Loading monitoring data', '正在加载监控数据', '正在載入監控資料', 'Chargement des données de surveillance', '監視データを読み込み中', 'Загрузка данных мониторинга', 'Đang tải dữ liệu giám sát'],
  'No model monitoring configured': ['No model monitoring configured', '尚未配置模型监控', '尚未設定模型監控', 'Aucun monitoring de modèle configuré', 'モデル監視が設定されていません', 'Мониторинг моделей не настроен', 'Chưa cấu hình giám sát mô hình'],
  'Operational': ['Operational', '运行正常', '運作正常', 'Opérationnel', '稼働中', 'Работает', 'Đang hoạt động'],
  'Slow': ['Slow', '响应缓慢', '回應緩慢', 'Lent', '低速', 'Медленно', 'Chậm'],
  'Incident': ['Incident', '异常', '異常', 'Incident', '障害', 'Сбой', 'Sự cố'],
  'monitor_title': ['Monitor title', '监控标题', '監控標題', 'Titre du monitoring', '監視タイトル', 'Заголовок мониторинга', 'Tiêu đề giám sát'],
  'monitor_icon': ['Monitor icon URL', '监控图标地址', '監控圖示網址', 'URL de l’icône', '監視アイコン URL', 'URL значка мониторинга', 'URL biểu tượng giám sát'],
  'monitor_default_language': ['Default language', '默认语言', '預設語言', 'Langue par défaut', '既定の言語', 'Язык по умолчанию', 'Ngôn ngữ mặc định'],
  'monitor_base_url': ['Monitor base URL', '监控基础地址', '監控基礎網址', 'URL de base', '監視ベース URL', 'Базовый URL мониторинга', 'URL cơ sở giám sát'],
  'monitor_api_key': ['Monitor API key', '监控 API 密钥', '監控 API 金鑰', 'Clé API', '監視 API キー', 'API-ключ мониторинга', 'API key giám sát'],
  'monitor_chat_path': ['Chat endpoint path', '对话接口路径', '對話介面路徑', 'Chemin de l’endpoint', 'チャットエンドポイント', 'Путь эндпоинта чата', 'Đường dẫn endpoint chat'],
  'monitor_prompt': ['Monitor prompt', '监控提示词', '監控提示詞', 'Prompt de monitoring', '監視プロンプト', 'Промпт мониторинга', 'Prompt giám sát'],
  'monitor_group_name': ['Monitor group name', '监控分组名称', '監控分組名稱', 'Nom du groupe', '監視グループ名', 'Название группы мониторинга', 'Tên nhóm giám sát'],
  'monitor_models': ['Models to monitor (comma separated)', '要监控的模型（逗号分隔）', '要監控的模型（逗號分隔）', 'Modèles à surveiller (séparés par des virgules)', '監視するモデル（カンマ区切り）', 'Модели для мониторинга (через запятую)', 'Các mô hình giám sát (phân tách bằng dấu phẩy)'],
  'monitor_bucket_minutes': ['Bucket size (minutes)', '时间格子大小（分钟）', '時間格子大小（分鐘）', 'Taille des intervalles (minutes)', 'バケット間隔（分）', 'Размер интервала (минуты)', 'Kích thước ô (phút)'],
  'monitor_max_timeline_buckets': ['Maximum timeline cells', '最大时间格子数', '最大時間格子數', 'Nombre maximal de cellules', 'タイムライン最大セル数', 'Максимум ячеек временной шкалы', 'Số ô dòng thời gian tối đa'],
  'monitor_interval_ms': ['Check interval (ms)', '检测间隔（毫秒）', '檢測間隔（毫秒）', 'Intervalle de vérification (ms)', 'チェック間隔（ms）', 'Интервал проверки (мс)', 'Khoảng kiểm tra (ms)'],
  'monitor_timeout_ms': ['Request timeout (ms)', '请求超时（毫秒）', '請求逾時（毫秒）', 'Délai de requête (ms)', 'リクエストタイムアウト（ms）', 'Таймаут запроса (мс)', 'Thời gian chờ (ms)'],
  'monitor_slow_threshold_ms': ['Slow response threshold (ms)', '慢响应阈值（毫秒）', '慢回應閾值（毫秒）', 'Seuil de lenteur (ms)', '遅延しきい値（ms）', 'Порог медленного ответа (мс)', 'Ngưỡng phản hồi chậm (ms)'],
  'monitor_request_stagger_ms': ['Request stagger (ms)', '请求错峰（毫秒）', '請求錯峰（毫秒）', 'Décalage des requêtes (ms)', 'リクエスト間隔（ms）', 'Разнос запросов (мс)', 'Độ lệch yêu cầu (ms)'],
  'monitor_retention_days': ['Retention (days)', '保留天数', '保留天數', 'Rétention (jours)', '保持期間（日）', 'Срок хранения (дни)', 'Thời gian lưu (ngày)'],
  'monitor_detect_language_by_ip': ['Detect language by IP', '根据 IP 检测语言', '依 IP 偵測語言', 'Détecter la langue par IP', 'IP で言語を検出', 'Определять язык по IP', 'Phát hiện ngôn ngữ theo IP'],
  'Configure the status monitor': ['Configure the status monitor', '配置状态监控', '設定狀態監控', 'Configurer le monitoring', 'ステータス監視を設定', 'Настройка мониторинга состояния', 'Cấu hình giám sát trạng thái'],
}
const locales = ['en', 'zh', 'zh-TW', 'fr', 'ja', 'ru', 'vi']
for (const [key, values] of Object.entries(keys)) {
  for (const [index, lang] of locales.entries()) {
    const file = path.join(root, `${lang}.json`)
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (!data.translation[key]) data.translation[key] = values[index]
    fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
  }
}
