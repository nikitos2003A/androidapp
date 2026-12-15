Pod::Spec.new do |s|
  s.name = 'LumaVideo'
  s.version = '1.0.0'
  s.summary = 'Local Luma MP4 renderer'
  s.description = s.summary
  s.license = 'Proprietary'
  s.author = 'Luma'
  s.homepage = 'https://github.com/nikitos2003A/androidapp'
  s.source = { git: s.homepage + '.git' }
  s.platform = :ios, '15.1'
  s.static_framework = true
  s.swift_version = '5.9'
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'AVKit', 'CoreGraphics'
  s.source_files = '*.swift'
end
