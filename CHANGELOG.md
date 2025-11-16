# Changelog - Super List Desktop

## Version 2.0 - Enhanced Edition (November 2025)

### 🎨 UI/UX Improvements
- **Modern Design**: Reorganized controls with grouped buttons for better organization
- **Mobile Responsive**: Complete mobile and tablet optimization with touch-friendly interface
- **Enhanced Status Bar**: Added word count, connection status, and improved layout
- **Focus Mode**: Distraction-free writing mode (F11) for better concentration
- **Improved Notifications**: Multi-line support and better duration handling

### 🚀 New Features
- **Multiple Export Formats**: 
  - Markdown export with proper hierarchical formatting
  - Plain text export with bullet points and numbering
  - Enhanced graph export options
- **Enhanced Keyboard Navigation**:
  - Tab navigation through notes
  - Arrow key navigation
  - Quick note creation (Ctrl+Enter)
  - Quick delete (Ctrl+Delete)
  - Alt+E/C for expand/collapse all
- **Performance Monitoring**: Built-in performance tracking for optimization
- **Connection Status**: Visual indicator of application status

### ♿ Accessibility Enhancements
- **Screen Reader Support**: Complete ARIA labels and live regions
- **Keyboard Navigation**: Full keyboard accessibility for all features
- **High Contrast Mode**: Automatic detection and optimization
- **Reduced Motion**: Respects user motion preferences
- **Touch Optimization**: Larger touch targets and gesture support

### 🔧 Technical Improvements
- **Modular Architecture**: Separated utility functions for better maintainability
- **Performance Optimization**: Debounced search and auto-save
- **Error Handling**: Improved error handling and user feedback
- **Code Organization**: Better separation of concerns and documentation
- **Memory Management**: Optimized rendering and cleanup

### 📱 Mobile Enhancements
- **Responsive Layout**: Adaptive layout for all screen sizes
- **Touch Navigation**: Optimized for mobile and tablet use
- **iOS Safari**: Prevents zoom on input focus
- **Android Compatibility**: Tested and optimized for Android browsers

### 🎯 Developer Experience
- **Utils Library**: Reusable utility functions for common operations
- **Performance Metrics**: Built-in performance monitoring and reporting
- **Debugging Tools**: Enhanced logging and debugging capabilities
- **Documentation**: Comprehensive code comments and README updates

---

## Version 1.0 - Original Release

### Core Features
- Hierarchical note organization
- File operations (New, Open, Save, Save As)
- Auto-save functionality
- Search with suggestions
- Dark mode support
- Graph export capabilities
- Desktop-like interface

---

## Migration Notes

### From Version 1.0 to 2.0
- All existing files remain compatible
- New features are automatically available
- No data migration required
- Performance improvements are transparent

### Recommended Actions
1. **Update Browser**: Ensure you're using a modern browser for best performance
2. **Test Mobile**: Try the new mobile interface on your devices
3. **Explore New Exports**: Try the new Markdown and text export options
4. **Use Focus Mode**: Press F11 for distraction-free writing
5. **Check Accessibility**: Enable screen reader if needed - full support is now available

---

## Future Roadmap

### Planned Features (v2.1)
- [ ] Real-time collaboration
- [ ] Cloud sync options
- [ ] Plugin system
- [ ] Advanced text formatting
- [ ] Template system
- [ ] Import from other note apps

### Performance Goals
- [ ] Sub-100ms render times for 1000+ notes
- [ ] Offline-first PWA capabilities
- [ ] Background sync when online
- [ ] Reduced memory footprint

---

*For support or feature requests, please check the README.md file or create an issue in the project repository.*

## Version 1.1 - Code Blocks & Multiline Notes (July 2025)

### 🔧 New Features
- **Code Blocks**: Convert any note into a code block with distinct styling.
- **Independent Code Titles**: Separate `codeTitle` property; double-click to rename without affecting code contents.
- **Single-Click Toggle**: Click to expand/collapse; outside click collapses all expanded blocks.
- **Preview Mode**: Collapsed blocks show a short preview for quick scanning.
- **Shortcut Ctrl+Q**: Instantly convert the focused note to a code block.

### 📝 Editing Enhancements
- **Multiline Notes**: Notes and code blocks use auto-growing textareas.
- **Auto-Grow Logic**: Dynamic height adjustment based on content length for improved readability.
- **Shift+Enter Newline**: Add line breaks without creating a new child note.
- **Focus on Creation**: Newly converted code blocks auto-expand and focus for immediate editing.

### 🛠️ Stability & Migration
- **Legacy Title Migration**: Automatically extracts `// @title:` markers into `codeTitle` and cleans note text.
- **Refined Collapse Handling**: Outside click detection prevents accidental immediate collapse after interactions.
- **Consistent Styling**: Purple title bar and improved dark mode adjustments for code blocks.

### ✅ Summary
Version 1.1 focuses on developer-style note taking: structured code blocks, better multiline editing UX, and smoother interactions preparing the foundation for larger UI/UX improvements in 2.0.

## 📱 **Live Demo**
Visit [TreeList on GitHub Pages](https://ahmedabdelmlak.github.io/TreeList/) to try it online.

## 🤝 **Contributing**
1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request
