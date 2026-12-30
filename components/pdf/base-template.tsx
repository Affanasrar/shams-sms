// components/pdf/base-template.tsx
import React from 'react'
import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer'
import fs from 'fs'
import path from 'path'

type ReportFormat = {
 id: string
 reportType: string
 name: string
 showLogo: boolean
 logoPosition: string
 logoUrl?: string | null
 headerText?: string | null
 footerText?: string | null
 titleFontSize: number
 titleFontFamily: string
 subtitleFontSize: number
 subtitleFontFamily: string
 bodyFontSize: number
 bodyFontFamily: string
 primaryColor: string
 secondaryColor: string
 accentColor: string
 backgroundColor: string
 pageOrientation: string
 pageSize: string
 marginTop: number
 marginBottom: number
 marginLeft: number
 marginRight: number
 showGeneratedDate: boolean
 showPageNumbers: boolean
 showInstitutionInfo: boolean
 institutionName: string
 institutionAddress?: string | null
 institutionPhone?: string | null
 institutionEmail?: string | null
}

interface BaseTemplateProps {
 title: string
 subtitle?: string
 generatedAt: Date | string
 format: ReportFormat
 children: React.ReactNode
}

export function BaseTemplate({ title, subtitle, generatedAt, format, children }: BaseTemplateProps) {
 const generatedDate = generatedAt instanceof Date ? generatedAt : new Date(generatedAt)

 // Get logo safely (supports remote http(s) URLs and sanitized local raster images inside public/)
 const getLogoSrc = (): string | null => {
 const publicRoot = path.resolve(process.cwd(), 'public')

 if (format.logoUrl) {
 if (/^https?:\/\//i.test(format.logoUrl)) {
 // Only pass non-SVG remote URLs to @react-pdf/renderer
 if (!format.logoUrl.toLowerCase().endsWith('.svg')) {
 return format.logoUrl
 }
 } else {
 try {
 const normalizedRel = format.logoUrl.replace(/^\/+/, '')
 const resolvedPath = path.resolve(publicRoot, normalizedRel)
 const ext = path.extname(resolvedPath).toLowerCase().slice(1)
 // Prevent path traversal outside public/ and skip unsupported SVG
 if (
 resolvedPath.startsWith(publicRoot + path.sep) &&
 ['png', 'jpg', 'jpeg'].includes(ext) &&
 fs.existsSync(resolvedPath)
 ) {
 const logoBuffer = fs.readFileSync(resolvedPath)
 const mimeType = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`
 return `data:${mimeType};base64,${logoBuffer.toString('base64')}`
 }
 } catch (error) {
 console.warn('Custom logo file could not be read:', error)
 }
 }
 }

 // Fall back to default local raster logo files
 const logoExtensions = ['png', 'jpg', 'jpeg']
 const publicPath = path.join(publicRoot, 'assets', 'images')

 for (const ext of logoExtensions) {
 try {
 const logoPath = path.join(publicPath, `logo.${ext}`)
 if (fs.existsSync(logoPath)) {
 const logoBuffer = fs.readFileSync(logoPath)
 const mimeType = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`
 return `data:${mimeType};base64,${logoBuffer.toString('base64')}`
 }
 } catch (error) {
 console.warn(`Logo file logo.${ext} could not be read:`, error)
 }
 }

 return null
 }

 const logoSrc = format.showLogo ? getLogoSrc() : null
 const showLeftLogo = Boolean(
 logoSrc && (format.logoPosition.includes('left') || format.logoPosition === 'header' || !format.logoPosition.includes('right'))
 )
 const showRightLogo = Boolean(logoSrc && format.logoPosition.includes('right'))

 // Create dynamic styles based on format
 const dynamicStyles = StyleSheet.create({
 page: {
 backgroundColor: format.backgroundColor,
 paddingTop: format.marginTop,
 paddingBottom: format.marginBottom + 28,
 paddingLeft: format.marginLeft,
 paddingRight: format.marginRight,
 fontFamily: format.bodyFontFamily,
 fontSize: format.bodyFontSize,
 },
 header: {
 marginBottom: 20,
 borderBottom: 2,
 borderBottomColor: format.accentColor,
 paddingBottom: 10,
 flexDirection: 'row',
 justifyContent: showRightLogo ? 'space-between' : 'flex-start',
 alignItems: 'center',
 },
 title: {
 fontSize: format.titleFontSize,
 fontFamily: format.titleFontFamily,
 color: format.primaryColor,
 marginBottom: 5,
 },
 subtitle: {
 fontSize: format.subtitleFontSize,
 fontFamily: format.subtitleFontFamily,
 color: format.secondaryColor,
 marginBottom: 10,
 },
 metadata: {
 flexDirection: 'row',
 justifyContent: 'space-between',
 marginBottom: 15,
 },
 metadataItem: {
 fontSize: format.bodyFontSize - 1,
 color: format.secondaryColor,
 },
 section: {
 marginBottom: 20,
 },
 sectionTitle: {
 fontSize: format.subtitleFontSize,
 fontFamily: format.subtitleFontFamily,
 color: format.primaryColor,
 marginBottom: 10,
 fontWeight: 'bold',
 },
 footer: {
 position: 'absolute',
 bottom: Math.max(12, format.marginBottom - 16),
 left: format.marginLeft,
 right: format.marginRight,
 flexDirection: 'row',
 justifyContent: 'space-between',
 alignItems: 'center',
 fontSize: Math.max(8, format.bodyFontSize - 2),
 color: format.secondaryColor,
 borderTop: 1,
 borderTopColor: format.secondaryColor,
 paddingTop: 6,
 },
 institutionInfo: {
 textAlign: 'center',
 marginBottom: 15,
 },
 institutionName: {
 fontSize: format.titleFontSize - 2,
 fontFamily: format.titleFontFamily,
 color: format.primaryColor,
 marginBottom: 5,
 },
 institutionDetail: {
 fontSize: format.bodyFontSize - 1,
 color: format.secondaryColor,
 marginBottom: 2,
 },
 logo: {
 width: 60,
 height: 60,
 marginRight: showLeftLogo ? 15 : 0,
 marginLeft: showRightLogo ? 15 : 0,
 }
 })

 // Page size mapping
 const pageSizeMap: Record<string, 'A4' | 'A3' | 'LETTER' | 'LEGAL'> = {
 A4: 'A4',
 A3: 'A3',
 Letter: 'LETTER',
 LETTER: 'LETTER',
 Legal: 'LEGAL',
 LEGAL: 'LEGAL',
 }
 const resolvedPageSize = pageSizeMap[format.pageSize] || 'A4'

 return (
 <Document>
 <Page
 size={resolvedPageSize}
 orientation={format.pageOrientation === 'landscape' ? 'landscape' : 'portrait'}
 style={dynamicStyles.page}
 >
 {/* Institution Info */}
 {format.showInstitutionInfo && (
 <View style={dynamicStyles.institutionInfo}>
 <Text style={dynamicStyles.institutionName}>{format.institutionName}</Text>
 {format.institutionAddress && (
 <Text style={dynamicStyles.institutionDetail}>{format.institutionAddress}</Text>
 )}
 {format.institutionPhone && (
 <Text style={dynamicStyles.institutionDetail}>Phone: {format.institutionPhone}</Text>
 )}
 {format.institutionEmail && (
 <Text style={dynamicStyles.institutionDetail}>Email: {format.institutionEmail}</Text>
 )}
 </View>
 )}

 {/* Header */}
 <View style={dynamicStyles.header}>
 {showLeftLogo && logoSrc && (
 // eslint-disable-next-line jsx-a11y/alt-text
 <Image src={logoSrc} style={dynamicStyles.logo} />
 )}

 <View style={{ flex: 1 }}>
 <Text style={dynamicStyles.title}>{format.headerText || title}</Text>
 {subtitle && <Text style={dynamicStyles.subtitle}>{subtitle}</Text>}
 </View>

 {showRightLogo && logoSrc && (
 // eslint-disable-next-line jsx-a11y/alt-text
 <Image src={logoSrc} style={dynamicStyles.logo} />
 )}
 </View>

 {/* Metadata */}
 {format.showGeneratedDate && (
 <View style={dynamicStyles.metadata}>
 <Text style={dynamicStyles.metadataItem}>
 Generated: {generatedDate.toLocaleDateString('en-US', { timeZone: 'Asia/Karachi' })} {generatedDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Karachi' })}
 </Text>
 <Text style={dynamicStyles.metadataItem}>
 Report: {format.name}
 </Text>
 </View>
 )}

 {/* Main Content */}
 {children}

 {/* Fixed Footer with optional Page Numbers */}
 {(format.footerText || format.showPageNumbers) && (
 <View style={dynamicStyles.footer} fixed>
 <Text>{format.footerText || ''}</Text>
 {format.showPageNumbers && (
 <Text
 render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
 />
 )}
 </View>
 )}
 </Page>
 </Document>
 )
}