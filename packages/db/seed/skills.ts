/**
 * The curated skills (ADR 0017), one per line:
 *
 *     slug | English label | Italian label | other names | other Italian names
 *
 * The Italian label is left out when it is the same. Labels are names too. A name with a `?` is also an
 * everyday word or means several things: it is stored, but the dictionary skips it. A name with a `&` says two skills, and stands in
 * both of their lines. Write a name with all
 * its breaks ("Node.js", not "NodeJS"): it is then found without them too.
 *
 * After a change: raise the version in `index.ts`, then `pnpm taxonomy:migrate <what_changed>`.
 */
export const SKILLS = {
  programming_language: `
javascript | JavaScript | | Java Script, JS, ECMAScript, ES6, Vanilla JS
typescript | TypeScript | | Type Script
python | Python | | Python 3
java | Java | | Java SE, Java 8, Java 11, Java 17, Java 21, Java Spring&, Java Spring Boot&
csharp | C# | | C Sharp, Visual C#
cpp | C++ | | C/C++, Visual C++
c | C | | C?, ANSI C, C programming, C language | linguaggio C
go | Go | | Go?, Golang, Go lang, Go language, Go developer, Go engineer
rust | Rust
ruby | Ruby
php | PHP | | PHP 7, PHP 8
swift | Swift | | Swift?, Swift language, Swift programming
kotlin | Kotlin
scala | Scala | | Scala?, Scala language
r | R | | R?, R language, R programming, RStudio | linguaggio R
perl | Perl
lua | Lua
dart | Dart
elixir | Elixir
erlang | Erlang
haskell | Haskell
clojure | Clojure
fsharp | F#
groovy | Groovy
objective-c | Objective-C
matlab | MATLAB
julia | Julia | | Julia?, Julia language
cobol | COBOL
fortran | Fortran
visual-basic | Visual Basic | | VB.NET, VB6, Visual Basic .NET
vba | VBA | | Visual Basic for Applications, Excel macros | macro Excel
powershell | PowerShell | | Power Shell
bash | Bash
shell-scripting | Shell scripting | Scripting shell | shell script, shell scripts, Unix shell | script shell
sql | SQL | | SQL queries, Structured Query Language | query SQL
pl-sql | PL/SQL
t-sql | T-SQL | | Transact-SQL
html | HTML | | HTML5, HTML 5
css | CSS | | CSS3, CSS 3
sass | Sass | | SCSS
abap | ABAP | | SAP ABAP
apex | Apex | | Apex?, Salesforce Apex
solidity | Solidity
assembly | Assembly | | Assembly?, Assembler, assembly language | linguaggio assembly
delphi | Delphi
rpg | IBM RPG | | RPG?, RPG ILE, RPGLE, AS/400 RPG | RPG AS/400
webassembly | WebAssembly | | Web Assembly, WASM
ocaml | OCaml
vhdl | VHDL
verilog | Verilog | | SystemVerilog
`,
  framework_library: `
react | React | | React.js
react-native | React Native
redux | Redux | | Redux Toolkit
next-js | Next.js
angular | Angular | | Angular 2+
angularjs | AngularJS | | Angular.js
vue-js | Vue.js | | Vue, Vue 3, Vuex, Pinia
nuxt | Nuxt | | Nuxt.js
svelte | Svelte | | SvelteKit, Svelte Kit
node-js | Node.js | | Node?
express | Express | | Express?, Express.js
nestjs | NestJS | | Nest.js
fastify | Fastify
jquery | jQuery
tailwind-css | Tailwind CSS | | Tailwind
bootstrap | Bootstrap
material-ui | Material UI | | MUI
three-js | Three.js
d3-js | D3.js | | D3
dotnet | .NET | | .NET Core, .NET Framework, dotnet, dot net, Microsoft .NET
asp-net | ASP.NET | | ASP.NET Core, ASP.NET MVC
entity-framework | Entity Framework | | EF Core, Entity Framework Core
blazor | Blazor
wpf | WPF | | Windows Presentation Foundation
winforms | WinForms | | Windows Forms, Win Forms
xamarin | Xamarin
maui | .NET MAUI | | MAUI?
spring | Spring | | Spring?, Spring Framework, Spring MVC, Spring Data, Spring Security, Spring Cloud, Java Spring&
spring-boot | Spring Boot | | Java Spring Boot&
hibernate | Hibernate | | Hibernate ORM
jpa | JPA | | Java Persistence API
java-ee | Java EE | | J2EE, JEE, Jakarta EE
quarkus | Quarkus
micronaut | Micronaut
jsf | JSF | | JavaServer Faces, PrimeFaces
gwt | GWT | | Google Web Toolkit
django | Django | | Django REST Framework
flask | Flask
fastapi | FastAPI | | Fast API
sqlalchemy | SQLAlchemy | | SQL Alchemy
pandas | pandas
numpy | NumPy
scipy | SciPy
scikit-learn | scikit-learn | | sklearn, scikit
pytorch | PyTorch
tensorflow | TensorFlow | | Tensor Flow
keras | Keras
xgboost | XGBoost | | LightGBM
spark | Apache Spark | | Spark?, PySpark, Spark SQL, Spark Streaming
hugging-face | Hugging Face
langchain | LangChain | | Lang Chain, LangGraph
llamaindex | LlamaIndex | | Llama Index
opencv | OpenCV
ruby-on-rails | Ruby on Rails | | Rails, RoR
laravel | Laravel
symfony | Symfony
codeigniter | CodeIgniter
zend | Zend Framework | | Laminas
flutter | Flutter
jetpack-compose | Jetpack Compose
swiftui | SwiftUI | | Swift UI
uikit | UIKit
ionic | Ionic
electron | Electron | | Electron?, Electron.js
phoenix | Phoenix | | Phoenix?, Phoenix Framework, Phoenix LiveView
rxjs | RxJS
graphql | GraphQL | | Graph QL
grpc | gRPC | | Protocol Buffers, protobuf
junit | JUnit
pytest | pytest
jest | Jest |
vitest | Vitest
testing-library | Testing Library | | React Testing Library
storybook | Storybook
webpack | webpack
vite | Vite | | Vite?, Vite.js
qt | Qt | | Qt?, Qt framework, QML
unity | Unity | | Unity?, Unity 3D, Unity engine
unreal-engine | Unreal Engine
prisma | Prisma | | Prisma?, Prisma ORM
akka | Akka
web-components | Web Components
celery | Celery
`,
  cloud_platform: `
aws | AWS | | Amazon Web Services, Amazon AWS
azure | Microsoft Azure | | Azure, MS Azure
google-cloud | Google Cloud | | GCP, Google Cloud Platform
aws-lambda | AWS Lambda | | Lambda?, Lambda functions
amazon-ec2 | Amazon EC2 | | EC2, AWS EC2
amazon-s3 | Amazon S3 | | S3, AWS S3
amazon-ecs | Amazon ECS | | ECS, AWS ECS, Fargate, AWS Fargate
amazon-eks | Amazon EKS | | EKS, AWS EKS
amazon-rds | Amazon RDS | | RDS, AWS RDS, Amazon Aurora, Aurora
aws-cloudformation | AWS CloudFormation | | CloudFormation, Cloud Formation, AWS CDK
aws-glue | AWS Glue
amazon-sagemaker | Amazon SageMaker | | SageMaker, AWS SageMaker
amazon-bedrock | Amazon Bedrock | | AWS Bedrock, Bedrock?
azure-functions | Azure Functions
azure-data-factory | Azure Data Factory | | Data Factory, ADF
azure-synapse | Azure Synapse | | Synapse Analytics, Azure Synapse Analytics
microsoft-fabric | Microsoft Fabric | | MS Fabric
google-kubernetes-engine | Google Kubernetes Engine | | GKE
vertex-ai | Vertex AI
cloudflare | Cloudflare | | Cloudflare Workers
vercel | Vercel
heroku | Heroku
digitalocean | DigitalOcean | | Digital Ocean
firebase | Firebase | | Firestore
supabase | Supabase
openshift | OpenShift | | Red Hat OpenShift, Open Shift
openstack | OpenStack | | Open Stack
oracle-cloud | Oracle Cloud | | OCI?, Oracle Cloud Infrastructure
ibm-cloud | IBM Cloud
vmware | VMware | | vSphere, VMware vSphere, ESXi, VM ware
hyper-v | Hyper-V
proxmox | Proxmox
citrix | Citrix
salesforce | Salesforce | | Salesforce CRM, Sales Cloud, Service Cloud
servicenow | ServiceNow | | Service Now
sap | SAP | | SAP?, SAP ERP, SAP ECC, SAP R/3, SAP modules | moduli SAP
sap-s4hana | SAP S/4HANA | | S/4HANA, S4 HANA
sap-btp | SAP BTP | | SAP Business Technology Platform
sap-fiori | SAP Fiori | | SAPUI5, UI5, Fiori
power-platform | Microsoft Power Platform | | Power Platform
power-apps | Power Apps | | Microsoft Power Apps
power-automate | Power Automate | | Microsoft Power Automate
dynamics-365 | Microsoft Dynamics 365 | | Dynamics 365, Microsoft Dynamics, D365, Business Central, Dynamics NAV, Navision
sharepoint | SharePoint | | Share Point, Microsoft SharePoint
microsoft-365 | Microsoft 365 | | Office 365, O365, M365
google-workspace | Google Workspace | | G Suite
linux | Linux | | GNU/Linux, Linux systems, Debian, CentOS | sistemi Linux
ubuntu | Ubuntu
red-hat | Red Hat Enterprise Linux | | RHEL, Red Hat, RedHat Linux
unix | Unix
windows-server | Windows Server | | Microsoft Windows Server
windows | Microsoft Windows | | MS Windows, Windows 10, Windows 11, Windows?
macos | macOS | | Mac OS, OS X
ios | iOS | | Apple iOS
android | Android | | Android SDK
as400 | IBM i (AS/400) | | AS/400, iSeries, IBM iSeries
mainframe | Mainframe | | z/OS, IBM mainframe
`,
  database: `
postgresql | PostgreSQL | | Postgres, Postgre SQL
mysql | MySQL | | My SQL
mariadb | MariaDB | | Maria DB
sql-server | Microsoft SQL Server | | SQL Server, MS SQL, MSSQL, MS SQL Server, SQL Server database, database SQL Server
oracle-database | Oracle Database | Database Oracle | Oracle DB, Oracle?, Oracle SQL, Oracle RDBMS | DB Oracle
sqlite | SQLite
mongodb | MongoDB | | Mongo, Mongo DB
redis | Redis
elasticsearch | Elasticsearch | | Elastic Search, ELK, ELK stack, OpenSearch
cassandra | Apache Cassandra | | Cassandra
dynamodb | Amazon DynamoDB | | DynamoDB, Dynamo DB
couchbase | Couchbase
neo4j | Neo4j
db2 | IBM Db2 | | DB2, IBM DB2
sap-hana | SAP HANA | | HANA
microsoft-access | Microsoft Access | | MS Access
snowflake | Snowflake
bigquery | BigQuery | | Big Query, Google BigQuery
redshift | Amazon Redshift | | Redshift, AWS Redshift
clickhouse | ClickHouse | | Click House
databricks | Databricks | | Delta Lake
teradata | Teradata
hive | Apache Hive | | Hive
hbase | HBase
cosmos-db | Azure Cosmos DB | | Cosmos DB
influxdb | InfluxDB
nosql | NoSQL databases | Database NoSQL | NoSQL, No-SQL, NoSQL database | database non relazionali
relational-databases | Relational databases | Database relazionali | relational database, RDBMS, SQL databases, SQL database | database relazionale, basi di dati relazionali, DB relazionali, database SQL
vector-databases | Vector databases | Database vettoriali | vector database, vector DB, pgvector, Pinecone | database vettoriale
`,
  tool: `
git | Git
github | GitHub | | Git Hub
gitlab | GitLab | | Git Lab
bitbucket | Bitbucket | | Bit Bucket
svn | Apache Subversion | | SVN, Subversion
docker | Docker | | Docker Compose, Docker Swarm
kubernetes | Kubernetes | | K8s
helm | Helm | | Helm charts
argo-cd | Argo CD | | ArgoCD
terraform | Terraform | | OpenTofu
ansible | Ansible
puppet | Puppet
chef | Chef | | Chef?, Chef Infra
pulumi | Pulumi
jenkins | Jenkins
github-actions | GitHub Actions
gitlab-ci | GitLab CI | | GitLab CI/CD
azure-devops | Azure DevOps | | Azure Pipelines, TFS, Team Foundation Server
circleci | CircleCI | | Circle CI
prometheus | Prometheus
grafana | Grafana
datadog | Datadog
new-relic | New Relic
splunk | Splunk
dynatrace | Dynatrace
sentry | Sentry
opentelemetry | OpenTelemetry | | Open Telemetry
nagios | Nagios
zabbix | Zabbix
kafka | Apache Kafka | | Kafka, Confluent
rabbitmq | RabbitMQ | | Rabbit MQ
activemq | ActiveMQ
airflow | Apache Airflow | | Airflow
dbt | dbt
hadoop | Apache Hadoop | | Hadoop, HDFS
flink | Apache Flink | | Flink
nifi | Apache NiFi | | NiFi
informatica | Informatica PowerCenter | | Informatica?, PowerCenter
talend | Talend
ssis | SQL Server Integration Services | | SSIS
ssrs | SQL Server Reporting Services | | SSRS
ssas | SQL Server Analysis Services | | SSAS
fivetran | Fivetran
power-bi | Power BI | | PowerBI, Microsoft Power BI
dax | DAX
tableau | Tableau
looker | Looker | | Looker Studio, LookML
qlik | Qlik | | QlikView, Qlik Sense, QlikSense
microstrategy | MicroStrategy
metabase | Metabase
google-analytics | Google Analytics | | GA4
google-tag-manager | Google Tag Manager | | GTM?
excel | Microsoft Excel | | Excel?, MS Excel, advanced Excel, Excel skills | Excel avanzato, uso di Excel
microsoft-office | Microsoft Office | | MS Office, Office suite, Microsoft Office Suite, Office Automation | pacchetto Office, suite Office
google-sheets | Google Sheets | Fogli Google
jupyter | Jupyter | | Jupyter Notebook, Jupyter notebooks
mlflow | MLflow
kubeflow | Kubeflow
jira | Jira | | Atlassian Jira
confluence | Confluence | | Atlassian Confluence
trello | Trello
asana | Asana
notion | Notion | | Notion?
slack | Slack |
microsoft-teams | Microsoft Teams | | MS Teams
figma | Figma
sketch | Sketch | | Sketch?
adobe-xd | Adobe XD
invision | InVision
miro | Miro
photoshop | Adobe Photoshop | | Photoshop
illustrator | Adobe Illustrator | | Illustrator?
indesign | Adobe InDesign | | InDesign
after-effects | Adobe After Effects | | After Effects
adobe-creative-suite | Adobe Creative Cloud | | Adobe Creative Suite, Adobe Suite, Creative Cloud | suite Adobe
blender | Blender
autocad | AutoCAD | | Auto CAD
solidworks | SolidWorks | | Solid Works
webflow | Webflow
wordpress | WordPress | | Word Press, WooCommerce, Woo Commerce
drupal | Drupal
joomla | Joomla
magento | Magento | | Adobe Commerce
shopify | Shopify
prestashop | PrestaShop | | Presta Shop
liferay | Liferay
adobe-experience-manager | Adobe Experience Manager | | AEM
contentful | Contentful
hubspot | HubSpot | | Hub Spot
zendesk | Zendesk
selenium | Selenium | | Selenium WebDriver
cypress | Cypress | | Cypress.io
playwright | Playwright
appium | Appium
cucumber | Cucumber
postman | Postman
jmeter | JMeter | | Apache JMeter
k6 | k6
testrail | TestRail | | Test Rail
sonarqube | SonarQube | | Sonar Qube
maven | Apache Maven | | Maven
gradle | Gradle
npm | npm | | yarn, pnpm
visual-studio | Visual Studio
visual-studio-code | Visual Studio Code | | VS Code, VSCode
intellij | IntelliJ IDEA | | IntelliJ
eclipse | Eclipse IDE | | Eclipse
xcode | Xcode
android-studio | Android Studio
swagger | OpenAPI / Swagger | | Swagger, OpenAPI, Open API
nginx | NGINX
apache-http-server | Apache HTTP Server | | Apache?, Apache web server, httpd | web server Apache
tomcat | Apache Tomcat | | Tomcat
jboss | JBoss / WildFly | | JBoss, WildFly
weblogic | Oracle WebLogic | | WebLogic
websphere | IBM WebSphere | | WebSphere
iis | Microsoft IIS | | IIS, Internet Information Services
active-directory | Active Directory | | Azure Active Directory, Azure AD, Entra ID, Microsoft Entra
exchange | Microsoft Exchange | | Exchange Server, Exchange Online
intune | Microsoft Intune | | Intune
sccm | Microsoft SCCM | | SCCM, System Center Configuration Manager
veeam | Veeam
netapp | NetApp
fortinet | Fortinet | | FortiGate
palo-alto | Palo Alto Networks | | Palo Alto?, Palo Alto firewall
cisco | Cisco | | Cisco IOS, Cisco NX-OS
wireshark | Wireshark
burp-suite | Burp Suite
metasploit | Metasploit
nessus | Nessus
kali-linux | Kali Linux
crowdstrike | CrowdStrike
microsoft-sentinel | Microsoft Sentinel | | Azure Sentinel
qradar | IBM QRadar | | QRadar
hashicorp-vault | HashiCorp Vault | | Vault?
keycloak | Keycloak
okta | Okta
kong | Kong | | Kong?, Kong Gateway
mulesoft | MuleSoft | | Mule ESB
camunda | Camunda
zapier | Zapier
n8n | n8n
arduino | Arduino
raspberry-pi | Raspberry Pi
arcgis | ArcGIS | | Esri ArcGIS
qgis | QGIS
labview | LabVIEW
stripe | Stripe | | Stripe?, Stripe API
launchdarkly | LaunchDarkly
segment | Segment | | Segment?, Twilio Segment
amplitude | Amplitude | | Amplitude?
mixpanel | Mixpanel
github-copilot | GitHub Copilot | | Copilot?
claude | Claude | | Claude?, Claude Code
chatgpt | ChatGPT | | Chat GPT, OpenAI API
cursor | Cursor | | Cursor?, Cursor IDE
xml | XML
json | JSON
yaml | YAML
`,
  practice: `
agile | Agile | | Agile methodology, Agile methodologies, Agile development | metodologia Agile, metodologie Agile, metodologie agili, metodologia agile, sviluppo agile
scrum | Scrum | | Scrum Master
kanban | Kanban
safe | SAFe | | SAFe?, Scaled Agile, Scaled Agile Framework
waterfall | Waterfall
devops | DevOps | | Dev Ops, DevOps practices | pratiche DevOps
devsecops | DevSecOps
ci-cd | CI/CD | | continuous integration, continuous delivery, continuous deployment, CI/CD pipelines, CI/CD pipeline | integrazione continua, pipeline CI/CD
infrastructure-as-code | Infrastructure as code | | IaC
gitops | GitOps | | Git Ops
site-reliability | Site reliability engineering | | SRE?, site reliability, SLOs, SLO, SLIs
observability | Observability | Osservabilità
monitoring | System monitoring | Monitoraggio dei sistemi | monitoring and alerting, monitoring tools | monitoraggio sistemi, strumenti di monitoraggio
incident-management | Incident management | Gestione degli incidenti | incident response, on-call | gestione incidenti, gestione incident
rest-api | REST APIs | API REST | REST API, RESTful, RESTful API, RESTful APIs, REST?, REST services, RESTful services, REST web services | servizi REST, servizi RESTful, API RESTful
soap | SOAP
api-design | API design | Progettazione di API | API development, design APIs, build APIs | sviluppo di API, sviluppo API, progettazione API
api-integration | API integration | Integrazione di API | API integrations, third-party integrations, system integration, systems integration | integrazione API, integrazione di sistemi, integrazioni API, integrazione sistemi
web-services | Web services | Servizi web | web service
microservices | Microservices | Microservizi | micro-services, microservice, microservice architecture, microservices architecture | architetture a microservizi, architettura a microservizi, micro-servizi
event-driven-architecture | Event-driven architecture | Architettura a eventi | event-driven, event-driven architectures, event-driven systems, event streaming | architetture ad eventi
serverless | Serverless
distributed-systems | Distributed systems | Sistemi distribuiti | distributed system | architetture distribuite
system-design | System design | Progettazione di sistemi | systems design, software architecture, software architectures, solution architecture | architettura software, architetture software, progettazione software
design-patterns | Design patterns | Design pattern | software design patterns, SOLID principles, SOLID? | pattern di progettazione, principi SOLID
domain-driven-design | Domain-driven design | | DDD
object-oriented-programming | Object-oriented programming | Programmazione a oggetti | OOP, object-oriented, object-oriented design | programmazione ad oggetti, programmazione orientata agli oggetti, OO?
functional-programming | Functional programming | Programmazione funzionale
clean-code | Clean code | | clean architecture
refactoring | Refactoring
code-review | Code review | Revisione del codice | code reviews | revisione codice
pair-programming | Pair programming
test-driven-development | Test-driven development | | TDD, BDD, behavior-driven development
version-control | Version control | Controllo di versione | version control systems, source control, versioning tools | controllo versione, versionamento, sistemi di versionamento, versionamento del codice
software-testing | Software testing | Collaudo del software | testing? | test del software, collaudo software, test software
test-automation | Test automation | Automazione dei test | automated testing, automated tests, automation testing | test automatici, test automatizzati, automazione test
unit-testing | Unit testing | Test unitari | unit test, unit tests | unit testing, test di unità
integration-testing | Integration testing | Test di integrazione | integration test, integration tests | test d'integrazione
end-to-end-testing | End-to-end testing | Test end-to-end | E2E testing, end-to-end tests, E2E tests
performance-testing | Performance testing | Test di performance | load testing, stress testing | test di carico, test prestazionali
manual-testing | Manual testing | Test manuali | manual test
regression-testing | Regression testing | Test di regressione | regression tests | test di non regressione
user-acceptance-testing | User acceptance testing | Test di accettazione | UAT, acceptance testing
quality-assurance | Quality assurance | Assicurazione della qualità | QA | controllo qualità del software
performance-optimization | Performance optimization | Ottimizzazione delle prestazioni | performance tuning, performance optimisation, web performance, query optimization | ottimizzazione delle performance, ottimizzazione performance
debugging | Debugging | | debug, troubleshooting | risoluzione dei bug, risoluzione bug
technical-documentation | Technical documentation | Documentazione tecnica | technical writing | redazione di documentazione tecnica
requirements-analysis | Requirements analysis | Analisi dei requisiti | requirements gathering, requirement analysis, requirements engineering | analisi requisiti, raccolta dei requisiti, raccolta requisiti
functional-analysis | Functional analysis | Analisi funzionale | functional specifications | analisi funzionali, specifiche funzionali
technical-analysis | Technical analysis | Analisi tecnica | technical specifications | analisi tecniche, specifiche tecniche
uml | UML | | Unified Modeling Language
bpmn | BPMN
itil | ITIL
prince2 | PRINCE2
project-management | Project management | Gestione di progetti | project manager? | gestione progetti, gestione dei progetti, gestione di progetto
product-management | Product management | Gestione del prodotto | product strategy
product-discovery | Product discovery
roadmapping | Product roadmapping | Roadmap di prodotto | product roadmap, product roadmaps, roadmapping
backlog-management | Backlog management | Gestione del backlog | backlog refinement, backlog grooming, product backlog | gestione backlog
user-stories | User stories | | user story
stakeholder-management | Stakeholder management | Gestione degli stakeholder | managing stakeholders | gestione stakeholder
ab-testing | A/B testing | Test A/B | A/B tests, A/B test, split testing
okr | OKRs | OKR | OKR
ux-design | UX design | | user experience design, UX, user experience, UX/UI, UI/UX | progettazione UX, esperienza utente
ui-design | UI design | | user interface design, interface design, UI? | progettazione di interfacce, design di interfacce
ux-research | User research | Ricerca sugli utenti | UX research, user interviews, usability testing | test di usabilità, ricerca utente
interaction-design | Interaction design
visual-design | Visual design
product-design | Product design
design-systems | Design systems | Design system | design system
prototyping | Prototyping | Prototipazione | prototypes, rapid prototyping | prototipi
wireframing | Wireframing | | wireframe, wireframes, mockup, mockups
design-thinking | Design thinking
responsive-design | Responsive design | | responsive web design, mobile-first | design responsivo
accessibility | Web accessibility | Accessibilità web | WCAG, accessibility?, a11y, accessible interfaces | accessibilità digitale
front-end-development | Front-end development | Sviluppo front-end | front-end technologies | sviluppo frontend, tecnologie front-end
back-end-development | Back-end development | Sviluppo back-end | back-end services, back-end systems | sviluppo backend
full-stack-development | Full-stack development | Sviluppo full-stack
mobile-development | Mobile development | Sviluppo mobile | mobile app development, mobile apps | sviluppo di app mobile, applicazioni mobile, app mobile
web-development | Web development | Sviluppo web | web applications, web application, web app development | applicazioni web, sviluppo di applicazioni web, applicativi web
embedded-systems | Embedded systems | Sistemi embedded | embedded software, firmware, firmware development | software embedded, sviluppo firmware
real-time-systems | Real-time systems | Sistemi real-time | RTOS, FreeRTOS
game-development | Game development | Sviluppo di videogiochi
low-code | Low-code | | no-code, low-code platforms
data-analysis | Data analysis | Analisi dei dati | data analytics, analyse data, analyze data | analisi dati, analisi di dati
data-engineering | Data engineering | Ingegneria dei dati
data-modeling | Data modeling | Modellazione dei dati | data modelling, data models | modellazione dati, modelli dati
data-pipelines | Data pipelines | Pipeline di dati | data pipeline | pipeline dati
data-warehousing | Data warehousing | Data warehouse | data warehouse, data warehouses, DWH
data-lake | Data lakes | Data lake | data lake, lakehouse, data lakehouse
etl | ETL | | ELT, ETL processes, ETL pipelines | processi ETL
data-visualization | Data visualization | Visualizzazione dei dati | data visualisation, dashboarding, dashboards | visualizzazione dati, dashboard
data-governance | Data governance | | data catalog, data lineage
data-quality | Data quality | Qualità dei dati | data validation | qualità del dato
data-migration | Data migration | Migrazione dei dati | data migrations | migrazione dati
big-data | Big data
stream-processing | Stream processing | Elaborazione di flussi di dati | real-time data processing, streaming data
business-intelligence | Business intelligence | | BI
reporting | Reporting | Reportistica | reports?
statistics | Statistics | Statistica | statistical analysis, statistical modeling, statistical methods | analisi statistica, analisi statistiche
data-science | Data science | | data scientist?
machine-learning | Machine learning | | ML, supervised learning, machine learning models | apprendimento automatico, modelli di machine learning
deep-learning | Deep learning | | neural networks, neural network | reti neurali
generative-ai | Generative AI | IA generativa | GenAI, Gen AI | AI generativa, intelligenza artificiale generativa
artificial-intelligence | Artificial intelligence | Intelligenza artificiale | AI? | IA?
llm | Large language models | Modelli linguistici di grandi dimensioni | LLM, LLMs, large language model
rag | Retrieval-augmented generation | | RAG
prompt-engineering | Prompt engineering
ai-agents | AI agents | Agenti AI | agentic AI, AI agent, agentic workflows | agenti IA
nlp | Natural language processing | Elaborazione del linguaggio naturale | NLP
computer-vision | Computer vision | Visione artificiale | image processing | elaborazione di immagini
mlops | MLOps | | ML Ops
recommendation-systems | Recommendation systems | Sistemi di raccomandazione | recommender systems
forecasting | Forecasting | Previsioni | time series, time series analysis | serie storiche
experimentation | Experimentation | Sperimentazione | Experimentation?, experiment design, online experiments, product experimentation | Sperimentazione?
algorithms | Algorithms and data structures | Algoritmi e strutture dati | algorithms, data structures | algoritmi, strutture dati
cloud-computing | Cloud computing | | cloud infrastructure, cloud platforms, cloud services, cloud-native, cloud architecture | infrastrutture cloud, servizi cloud, ambienti cloud, ambiente cloud, piattaforme cloud
containerization | Containerization | Containerizzazione | containers, containerisation, containerized applications | container, containerizzazione
virtualization | Virtualization | Virtualizzazione | virtual machines | macchine virtuali
system-administration | System administration | Amministrazione di sistemi | systems administration, server administration | amministrazione dei sistemi, gestione server, gestione dei server, amministrazione server
database-administration | Database administration | Amministrazione di database | DBA, database management | gestione database, gestione di database, amministrazione database
networking | Computer networking | Reti informatiche | TCP/IP, VLAN, VLANs, BGP, OSPF, routing and switching, network administration, computer networks, networking? | reti di computer, protocolli di rete, reti LAN, gestione delle reti
firewalls | Firewalls | Firewall | firewall
vpn | VPN | | VPNs
dns | DNS | | DHCP
load-balancing | Load balancing | Bilanciamento del carico | load balancers
backup-and-recovery | Backup and disaster recovery | Backup e disaster recovery | disaster recovery, business continuity, backup and recovery | backup
high-availability | High availability | Alta disponibilità | high-availability systems
technical-support | Technical support | Assistenza tecnica | IT support, help desk, service desk, end-user support, desktop support | supporto tecnico, supporto IT, assistenza informatica
ticketing | Ticketing systems | Sistemi di ticketing | ticketing system, ticketing | gestione ticket, sistema di ticketing
hardware-maintenance | Hardware maintenance | Manutenzione hardware | hardware troubleshooting | assistenza hardware
application-maintenance | Application maintenance | Manutenzione applicativa | software maintenance, corrective maintenance | manutenzione correttiva, manutenzione evolutiva, manutenzione del software, manutenzione software
information-security | Information security | Sicurezza informatica | cybersecurity, cyber security, infosec, IT security | sicurezza delle informazioni, sicurezza IT
application-security | Application security | Sicurezza applicativa | AppSec, secure coding, OWASP, OWASP Top 10 | sicurezza delle applicazioni
cloud-security | Cloud security | Sicurezza del cloud | | sicurezza cloud
network-security | Network security | Sicurezza di rete | | sicurezza delle reti
penetration-testing | Penetration testing | Penetration test | pentesting, pen testing, penetration tests, ethical hacking | test di penetrazione
vulnerability-management | Vulnerability management | Gestione delle vulnerabilità | vulnerability assessment, vulnerability assessments, vulnerability scanning | analisi delle vulnerabilità
threat-modeling | Threat modeling | Modellazione delle minacce | threat modelling
threat-detection | Threat detection | Rilevamento delle minacce | threat hunting, detection engineering, threat intelligence
siem | SIEM | | SOAR
soc | Security operations center | | SOC?, security operations
iam | Identity and access management | Gestione delle identità e degli accessi | IAM, identity management, access management | gestione degli accessi, gestione accessi
oauth | OAuth | | OAuth2, OAuth 2.0, OpenID Connect, OIDC, SAML, SSO, single sign-on
cryptography | Cryptography | Crittografia | encryption
risk-assessment | Risk assessment | Valutazione dei rischi | risk analysis, risk management | analisi dei rischi, gestione del rischio, valutazione del rischio, gestione dei rischi
iso-27001 | ISO 27001 | | ISO/IEC 27001, ISO27001
it-governance | IT governance | Governance IT | IT compliance
business-analysis | Business analysis | Analisi di business | business analyst?
process-improvement | Process improvement | Miglioramento dei processi | process optimization, continuous improvement, process automation | miglioramento continuo, automazione dei processi, ottimizzazione dei processi
automation | Workflow automation | Automazione dei flussi di lavoro | RPA, robotic process automation, automation?
change-management | Change management | Gestione del cambiamento
release-management | Release management | Gestione dei rilasci | release process | gestione delle release
seo | SEO | | search engine optimization, search engine optimisation
content-management-systems | Content management systems | Sistemi di gestione dei contenuti | CMS, content management system, headless CMS
spa | Single-page applications | Applicazioni single-page | single-page application, SPA?
pwa | Progressive web apps | | PWA, progressive web app
websocket | WebSockets | WebSocket | WebSocket, web sockets
message-queues | Message queues | Code di messaggi | message brokers, message broker, message queue, messaging systems
caching | Caching
scalability | Scalability | Scalabilità | scalable systems, high-traffic systems, scalable architectures
concurrency | Concurrency | Programmazione concorrente | multithreading, multi-threading, concurrent programming
open-source | Open source | | open-source software
plc-programming | PLC programming | Programmazione PLC | PLC, SCADA
iot | Internet of things | | IoT
robotics | Robotics | Robotica
`,
  domain_knowledge: `
fintech | Fintech | | FinTech, fin-tech
payments | Payments | Pagamenti | payment systems, payment processing, payments industry, digital payments | sistemi di pagamento, pagamenti digitali, pagamenti elettronici
banking | Banking | Settore bancario | banking sector, core banking | ambito bancario, bancario, banking
insurance | Insurance | Settore assicurativo | insurtech, insurance industry, insurance? | ambito assicurativo, assicurativo
finance | Finance | Finanza | financial services, finance? | servizi finanziari, settore finanziario, ambito finanziario
accounting | Accounting | Contabilità | bookkeeping
e-commerce | E-commerce | | online retail, eCommerce platforms | commercio elettronico
retail | Retail | | retail?, retail sector | grande distribuzione, settore retail
healthcare | Healthcare | Sanità | health care, healthtech, healthcare?, healthcare industry | settore sanitario, ambito sanitario
public-administration | Public administration | Pubblica amministrazione | public sector | settore pubblico, Pubbliche Amministrazioni
telecommunications | Telecommunications | Telecomunicazioni | telco, telecom
manufacturing | Manufacturing | Produzione industriale | manufacturing? | settore manifatturiero, ambito industriale
logistics | Logistics | Logistica | supply chain, supply chain management, warehouse management | gestione del magazzino, gestione magazzino
automotive | Automotive | | automotive industry | settore automotive
energy | Energy sector | Settore energetico | energy industry, utilities? | settore energia, ambito energy
education | EdTech | | e-learning, learning management system, LMS
marketing | Digital marketing | Marketing digitale | marketing automation, online marketing
advertising | Digital advertising | Pubblicità digitale | adtech, ad tech, programmatic advertising
crm | CRM | | customer relationship management, CRM systems
erp | ERP | Sistemi ERP | ERP systems, enterprise resource planning | gestionali ERP, software gestionali, software gestionale, ERP
hr-systems | HR systems | Sistemi HR | HRIS, payroll systems, HCM | gestione del personale
gdpr | GDPR | | GDPR?, GDPR compliance, GDPR requirements, data protection?, data privacy? | conformità GDPR, conformità al GDPR, normativa GDPR, protezione dei dati?
pci-dss | PCI DSS | | PCI-DSS, PCI compliance
regulatory-compliance | Regulatory compliance | Conformità normativa | regulatory requirements, compliance? | adempimenti normativi, conformità alle normative
electronic-invoicing | Electronic invoicing | Fatturazione elettronica | e-invoicing
gis | Geographic information systems | Sistemi informativi geografici | GIS, geospatial, geospatial data | sistemi informativi territoriali
blockchain | Blockchain | | smart contracts, web3
gaming | Gaming industry | Settore dei videogiochi | video games, gaming?
saas | SaaS | | software as a service, B2B SaaS
b2b | B2B
business-processes | Business processes | Processi aziendali | business process | processi di business
`,
  soft_skill: `
teamwork | Teamwork | Lavoro di squadra | team player, team-oriented, collaborative spirit, work in a team, collaboration skills, collaboration? | lavoro in team, lavorare in team, lavoro in gruppo, lavoro di gruppo, lavorare in gruppo, spirito di squadra, team working, team work, attitudine al lavoro in team, capacità di lavorare in team, spirito di collaborazione
communication | Communication | Comunicazione | communication skills, communicator, communication abilities, communicate clearly, communicate effectively, communication? | capacità comunicative, capacità di comunicazione, comunicazione?, doti comunicative, abilità comunicative, buone doti comunicative, capacità relazionali, doti relazionali
problem-solving | Problem solving | Risoluzione di problemi | problem-solving skills, solve problems, solving problems, problem solver, solve complex problems, solving complex problems | capacità di problem solving, risoluzione dei problemi, risoluzione problemi, attitudine al problem solving
analytical-thinking | Analytical thinking | Pensiero analitico | analytical skills, analytical mindset, critical thinking, analytical | capacità analitiche, capacità di analisi, capacità analitica, doti analitiche
autonomy | Working independently | Autonomia | work independently, autonomously, self-starter, autonomy, work autonomously, self-motivated | autonomia operativa, lavorare in autonomia, in autonomia, capacità di lavorare in autonomia
proactivity | Proactivity | Proattività | proactive, proactively, sense of initiative | proattivo, proattiva, spirito di iniziativa, spirito d'iniziativa, intraprendenza
ownership | Ownership | Senso di responsabilità | take ownership, sense of ownership, end-to-end ownership, ownership? | responsabilità?, assunzione di responsabilità
attention-to-detail | Attention to detail | Attenzione ai dettagli | detail-oriented, eye for detail | attenzione al dettaglio, precisione, cura dei dettagli
time-management | Time management | Gestione del tempo | prioritization, prioritisation, manage priorities, meet deadlines | rispetto delle scadenze, gestione delle priorità, gestire le priorità
organization | Organizational skills | Capacità organizzative | organisational skills, well-organized, organized? | capacità organizzativa, doti organizzative, organizzazione del lavoro
adaptability | Adaptability | Flessibilità | flexibility?, adaptable, fast-paced environment, fast-paced | Flessibilità?, adattabilità, capacità di adattamento, flessibilità mentale
willingness-to-learn | Willingness to learn | Voglia di imparare | eager to learn, continuous learning?, curiosity?, curious?, growth mindset, fast learner, quick learner, learning mindset | curiosità, voglia di crescere, desiderio di apprendere, capacità di apprendimento, propensione all'apprendimento, desiderio di crescere, voglia di apprendere, voglia di mettersi in gioco
leadership | Leadership | | leadership skills, technical leadership, tech lead?, lead teams | guida tecnica
team-management | Team management | Gestione del team | people management, managing teams, line management, team leadership, lead a team | coordinamento del team, gestione di team, coordinamento di team, coordinamento di risorse, gestione delle risorse, gestione risorse
mentoring | Mentoring | Affiancamento di colleghi | coaching, mentor?, mentorship?, mentor junior engineers, mentoring junior, mentor other engineers | mentoring, formazione dei colleghi
creativity | Creativity | Creatività | Creativity?, creative thinking, creative? | creativo?
decision-making | Decision making | Capacità decisionale | decision-making skills, make decisions | capacità decisionali
negotiation | Negotiation | Negoziazione | negotiation skills | capacità di negoziazione
presentation-skills | Presentation skills | Capacità di presentazione | public speaking, storytelling | parlare in pubblico
stress-management | Working under pressure | Gestione dello stress | under pressure, stress management | resistenza allo stress, lavorare sotto pressione, capacità di lavorare sotto stress
customer-focus | Customer focus | Orientamento al cliente | customer-centric, customer-oriented, user-centric, customer-focused, customer obsession | orientamento al risultato e al cliente, attenzione al cliente, gestione del cliente, gestione dei clienti
results-orientation | Results orientation | Orientamento ai risultati | results-oriented, results-driven, goal-oriented, data-driven, outcome-driven | orientamento al risultato, orientamento agli obiettivi
empathy | Empathy | Empatia | empathetic
cross-functional-collaboration | Cross-functional collaboration | Collaborazione interfunzionale | cross-functional teams, cross-functional, cross-functionally, cross-functional team | team interfunzionali, team cross-funzionali, team multidisciplinari
`,
  spoken_language: `
english | English | Inglese | English language, Italian and English&, English and Italian&, French and English&, English and French&, German and English&, English and German&, Spanish and English&, English and Spanish& | lingua inglese, inglese fluente, inglese tecnico, inglese scritto e parlato, inglese e italiano&, italiano e inglese&, inglese e francese&, francese e inglese&, inglese e tedesco&, tedesco e inglese&, inglese e spagnolo&, spagnolo e inglese&
italian | Italian | Italiano | Italian?, fluent in Italian, fluent Italian, Italian language, native Italian, Italian speaker, Italian and English&, English and Italian&, Italian speaking, Italian is a plus | italiano?, lingua italiana, italiano fluente, conoscenza dell'italiano, madrelingua italiana, italiano madrelingua, inglese e italiano&, italiano e inglese&
french | French | Francese | French?, fluent in French, fluent French, French language, native French, French speaker, French and English&, English and French& | francese?, lingua francese, francese fluente, conoscenza del francese, inglese e francese&, francese e inglese&
german | German | Tedesco | German?, fluent in German, fluent German, German language, native German, German speaker, German and English&, English and German& | tedesco?, lingua tedesca, tedesco fluente, conoscenza del tedesco, inglese e tedesco&, tedesco e inglese&
spanish | Spanish | Spagnolo | Spanish?, fluent in Spanish, fluent Spanish, Spanish language, native Spanish, Spanish speaker, Spanish and English&, English and Spanish& | spagnolo?, lingua spagnola, spagnolo fluente, conoscenza dello spagnolo, inglese e spagnolo&, spagnolo e inglese&
portuguese | Portuguese | Portoghese | Portuguese?, fluent in Portuguese, Portuguese language, Portuguese speaker | portoghese?, lingua portoghese
dutch | Dutch | Olandese | Dutch?, fluent in Dutch, fluent Dutch, Dutch language, Dutch speaker | olandese?, lingua olandese
polish | Polish | Polacco | Polish?, fluent in Polish, fluent Polish, Polish language | polacco?, lingua polacca
romanian | Romanian | Rumeno | Romanian?, fluent in Romanian, Romanian language | rumeno?, lingua rumena
russian | Russian | Russo | Russian?, fluent in Russian, Russian language | russo?, lingua russa
chinese | Chinese | Cinese | Chinese?, Mandarin, fluent in Chinese, Chinese language | cinese?, lingua cinese
japanese | Japanese | Giapponese | Japanese?, fluent in Japanese, Japanese language | giapponese?, lingua giapponese
arabic | Arabic | Arabo | Arabic?, fluent in Arabic, Arabic language | arabo?, lingua araba
`,
};
