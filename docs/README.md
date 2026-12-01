<div align="center">
  <h1>🚀 dxgen</h1>
  <p><strong>AI Documentation Agent - CLI-first tool for generating documentation</strong></p>

  <p>
    <a href="#installation"><img src="https://img.shields.io/badge/install-guide-blue?style=for-the-badge" alt="Installation" /></a>
    <a href="#quick-start"><img src="https://img.shields.io/badge/quick-start-green?style=for-the-badge" alt="Quick Start" /></a>
  </p>
</div>

### HIGHLIGHTS / FEATURES
- ⚡ **AI-Powered Documentation** – Generate comprehensive documentation using AI capabilities.
- 🔒 **CLI-First Approach** – Designed for seamless command-line usage.
- 🎯 **Monorepo Structure** – Efficiently manage multiple applications and shared libraries.

### TABLE OF CONTENTS
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Available Scripts](#available-scripts)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Architecture](#architecture)
- [Contributing](#contributing)
- [License](#license)

### PREREQUISITES
- Node.js version: **>= 10.0.0**
- Package manager: **npm**
- Environment variables: Required variables are specified in `.env.example`.

### INSTALLATION
```bash
# Clone the repository
git clone <actual-repo-url-if-available>
cd dxgen

# Install dependencies
npm install

# Setup environment
cp .env.example .env
```

### QUICK START
```bash
npm run dev  # Start the development server
```

### AVAILABLE SCRIPTS
| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server using Turborepo |
| `npm run dxgen` | Run the CLI tool for generating documentation |
| `npm run build` | Build the project for production |
| `npm run lint` | Lint the project code |
| `npm run test` | Run tests for the project |
| `npm run test:analyzer-parity` | Check analyzer parity |
| `npm run benchmark:analyzers` | Benchmark analyzers |
| `npm run test:rag-parity` | Check RAG parity |
| `npm run benchmark:rag` | Benchmark RAG |
| `npm run test:tokenizer-parity` | Check tokenizer parity |
| `npm run benchmark:tokenizers` | Benchmark tokenizers |

### PROJECT STRUCTURE
```
dxgen/
├── apps/     # Application packages
│   ├── cli/      # CLI tool for documentation generation
│   └── frontend/  # Frontend application for documentation management
├── docs/     # Documentation
├── packages/     # Shared packages/libraries
│   ├── dxgen/    # Core functionality of the documentation agent
│   ├── @dxgen/cli/ # CLI package
│   ├── @repo/ai/ # Core logic for documentation generation
│   └── @repo/rag/ # Handles retrieval-augmented generation processes
├── scripts/
├── crates/
├── README.md
├── biome.json     # Biome config
├── package-lock.json
├── package.json     # Package configuration
├── tsconfig.json     # TypeScript config
├── tsup.config.ts
├── turbo.json     # Turborepo config
└── ... (3 other config/doc files)
```

### CONFIGURATION
- **Biome Configuration**: Configures linting and formatting rules.
- **Environment Variables**: Required variables are specified in `.env.example`.

### ARCHITECTURE
dxgen is structured as a monorepo using Turborepo, allowing for efficient management of multiple applications and shared libraries. The project includes a CLI tool for generating documentation, leveraging AI capabilities to provide comprehensive and context-aware outputs.

### CONTRIBUTING
We welcome contributions! Please read our [CONTRIBUTING.md](CONTRIBUTING.md) for details on our code of conduct, and the process for submitting pull requests.

### LICENSE
This project is licensed under the ISC License - see the [LICENSE](LICENSE) file for details.