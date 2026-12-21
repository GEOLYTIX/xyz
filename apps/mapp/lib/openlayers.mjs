/**
## /openlayers

The module imports the modules of the `ol` peer dependency, and exports a namespace with the same shape as the `ol` global from `ol/dist/ol.js`.

The mapp module only imports the openlayers module if the `ol` global has not been loaded. The `ol` modules are external to the build. They are resolved by the bundler or the import map of the site.

This file is written by scripts/openlayersModule.mjs. Do not edit it.

@requires /utils/olNamespace

@module /openlayers
*/

import * as $array from 'ol/array.js';
import * as $asserts from 'ol/asserts.js';
import * as $Collection from 'ol/Collection.js';
import * as $CollectionEventType from 'ol/CollectionEventType.js';
import * as $centerconstraint from 'ol/centerconstraint.js';
import * as $color from 'ol/color.js';
import * as $colorlike from 'ol/colorlike.js';
import * as $console from 'ol/console.js';
import * as $control$Attribution from 'ol/control/Attribution.js';
import * as $control$Control from 'ol/control/Control.js';
import * as $control$defaults from 'ol/control/defaults.js';
import * as $control$FullScreen from 'ol/control/FullScreen.js';
import * as $control$MousePosition from 'ol/control/MousePosition.js';
import * as $control$OverviewMap from 'ol/control/OverviewMap.js';
import * as $control$Rotate from 'ol/control/Rotate.js';
import * as $control$ScaleLine from 'ol/control/ScaleLine.js';
import * as $control$Zoom from 'ol/control/Zoom.js';
import * as $control$ZoomSlider from 'ol/control/ZoomSlider.js';
import * as $control$ZoomToExtent from 'ol/control/ZoomToExtent.js';
import * as $control from 'ol/control.js';
import * as $coordinate from 'ol/coordinate.js';
import * as $css from 'ol/css.js';
import * as $DataTile from 'ol/DataTile.js';
import * as $Disposable from 'ol/Disposable.js';
import * as $dom from 'ol/dom.js';
import * as $easing from 'ol/easing.js';
import * as $events$condition from 'ol/events/condition.js';
import * as $events$Event from 'ol/events/Event.js';
import * as $events$EventType from 'ol/events/EventType.js';
import * as $events$Key from 'ol/events/Key.js';
import * as $events$SnapEvent from 'ol/events/SnapEvent.js';
import * as $events$Target from 'ol/events/Target.js';
import * as $events from 'ol/events.js';
import * as $expr$cpu from 'ol/expr/cpu.js';
import * as $expr$expression from 'ol/expr/expression.js';
import * as $expr$gpu from 'ol/expr/gpu.js';
import * as $extent$Relationship from 'ol/extent/Relationship.js';
import * as $extent from 'ol/extent.js';
import * as $Feature from 'ol/Feature.js';
import * as $featureloader from 'ol/featureloader.js';
import * as $format$EsriJSON from 'ol/format/EsriJSON.js';
import * as $format$Feature from 'ol/format/Feature.js';
import * as $format$filter$And from 'ol/format/filter/And.js';
import * as $format$filter$Bbox from 'ol/format/filter/Bbox.js';
import * as $format$filter$Comparison from 'ol/format/filter/Comparison.js';
import * as $format$filter$ComparisonBinary from 'ol/format/filter/ComparisonBinary.js';
import * as $format$filter$Contains from 'ol/format/filter/Contains.js';
import * as $format$filter$Disjoint from 'ol/format/filter/Disjoint.js';
import * as $format$filter$During from 'ol/format/filter/During.js';
import * as $format$filter$DWithin from 'ol/format/filter/DWithin.js';
import * as $format$filter$EqualTo from 'ol/format/filter/EqualTo.js';
import * as $format$filter$Filter from 'ol/format/filter/Filter.js';
import * as $format$filter$GreaterThan from 'ol/format/filter/GreaterThan.js';
import * as $format$filter$GreaterThanOrEqualTo from 'ol/format/filter/GreaterThanOrEqualTo.js';
import * as $format$filter$Intersects from 'ol/format/filter/Intersects.js';
import * as $format$filter$IsBetween from 'ol/format/filter/IsBetween.js';
import * as $format$filter$IsLike from 'ol/format/filter/IsLike.js';
import * as $format$filter$IsNull from 'ol/format/filter/IsNull.js';
import * as $format$filter$LessThan from 'ol/format/filter/LessThan.js';
import * as $format$filter$LessThanOrEqualTo from 'ol/format/filter/LessThanOrEqualTo.js';
import * as $format$filter$LogicalNary from 'ol/format/filter/LogicalNary.js';
import * as $format$filter$Not from 'ol/format/filter/Not.js';
import * as $format$filter$NotEqualTo from 'ol/format/filter/NotEqualTo.js';
import * as $format$filter$Or from 'ol/format/filter/Or.js';
import * as $format$filter$ResourceId from 'ol/format/filter/ResourceId.js';
import * as $format$filter$Spatial from 'ol/format/filter/Spatial.js';
import * as $format$filter$Within from 'ol/format/filter/Within.js';
import * as $format$filter from 'ol/format/filter.js';
import * as $format$GeoJSON from 'ol/format/GeoJSON.js';
import * as $format$GML from 'ol/format/GML.js';
import * as $format$GML2 from 'ol/format/GML2.js';
import * as $format$GML3 from 'ol/format/GML3.js';
import * as $format$GML32 from 'ol/format/GML32.js';
import * as $format$GMLBase from 'ol/format/GMLBase.js';
import * as $format$GPX from 'ol/format/GPX.js';
import * as $format$IGC from 'ol/format/IGC.js';
import * as $format$IIIFInfo from 'ol/format/IIIFInfo.js';
import * as $format$JSONFeature from 'ol/format/JSONFeature.js';
import * as $format$KML from 'ol/format/KML.js';
import * as $format$MVT from 'ol/format/MVT.js';
import * as $format$OSMXML from 'ol/format/OSMXML.js';
import * as $format$OWS from 'ol/format/OWS.js';
import * as $format$Polyline from 'ol/format/Polyline.js';
import * as $format$TextFeature from 'ol/format/TextFeature.js';
import * as $format$TopoJSON from 'ol/format/TopoJSON.js';
import * as $format$WFS from 'ol/format/WFS.js';
import * as $format$WKB from 'ol/format/WKB.js';
import * as $format$WKT from 'ol/format/WKT.js';
import * as $format$WMSCapabilities from 'ol/format/WMSCapabilities.js';
import * as $format$WMSGetFeatureInfo from 'ol/format/WMSGetFeatureInfo.js';
import * as $format$WMTSCapabilities from 'ol/format/WMTSCapabilities.js';
import * as $format$XML from 'ol/format/XML.js';
import * as $format$XMLFeature from 'ol/format/XMLFeature.js';
import * as $format$xlink from 'ol/format/xlink.js';
import * as $format$xsd from 'ol/format/xsd.js';
import * as $format from 'ol/format.js';
import * as $functions from 'ol/functions.js';
import * as $Geolocation from 'ol/Geolocation.js';
import * as $geom$Circle from 'ol/geom/Circle.js';
import * as $geom$flat$area from 'ol/geom/flat/area.js';
import * as $geom$flat$center from 'ol/geom/flat/center.js';
import * as $geom$flat$closest from 'ol/geom/flat/closest.js';
import * as $geom$flat$contains from 'ol/geom/flat/contains.js';
import * as $geom$flat$deflate from 'ol/geom/flat/deflate.js';
import * as $geom$flat$flip from 'ol/geom/flat/flip.js';
import * as $geom$flat$geodesic from 'ol/geom/flat/geodesic.js';
import * as $geom$flat$inflate from 'ol/geom/flat/inflate.js';
import * as $geom$flat$interiorpoint from 'ol/geom/flat/interiorpoint.js';
import * as $geom$flat$interpolate from 'ol/geom/flat/interpolate.js';
import * as $geom$flat$intersectsextent from 'ol/geom/flat/intersectsextent.js';
import * as $geom$flat$length from 'ol/geom/flat/length.js';
import * as $geom$flat$linechunk from 'ol/geom/flat/linechunk.js';
import * as $geom$flat$lineoffset from 'ol/geom/flat/lineoffset.js';
import * as $geom$flat$orient from 'ol/geom/flat/orient.js';
import * as $geom$flat$reverse from 'ol/geom/flat/reverse.js';
import * as $geom$flat$segments from 'ol/geom/flat/segments.js';
import * as $geom$flat$simplify from 'ol/geom/flat/simplify.js';
import * as $geom$flat$straightchunk from 'ol/geom/flat/straightchunk.js';
import * as $geom$flat$textpath from 'ol/geom/flat/textpath.js';
import * as $geom$flat$topology from 'ol/geom/flat/topology.js';
import * as $geom$flat$transform from 'ol/geom/flat/transform.js';
import * as $geom$Geometry from 'ol/geom/Geometry.js';
import * as $geom$GeometryCollection from 'ol/geom/GeometryCollection.js';
import * as $geom$LinearRing from 'ol/geom/LinearRing.js';
import * as $geom$LineString from 'ol/geom/LineString.js';
import * as $geom$MultiLineString from 'ol/geom/MultiLineString.js';
import * as $geom$MultiPoint from 'ol/geom/MultiPoint.js';
import * as $geom$MultiPolygon from 'ol/geom/MultiPolygon.js';
import * as $geom$Point from 'ol/geom/Point.js';
import * as $geom$Polygon from 'ol/geom/Polygon.js';
import * as $geom$SimpleGeometry from 'ol/geom/SimpleGeometry.js';
import * as $geom from 'ol/geom.js';
import * as $has from 'ol/has.js';
import * as $Image from 'ol/Image.js';
import * as $ImageCanvas from 'ol/ImageCanvas.js';
import * as $ImageState from 'ol/ImageState.js';
import * as $ImageTile from 'ol/ImageTile.js';
import * as $interaction$DblClickDragZoom from 'ol/interaction/DblClickDragZoom.js';
import * as $interaction$DoubleClickZoom from 'ol/interaction/DoubleClickZoom.js';
import * as $interaction$DragAndDrop from 'ol/interaction/DragAndDrop.js';
import * as $interaction$DragBox from 'ol/interaction/DragBox.js';
import * as $interaction$DragPan from 'ol/interaction/DragPan.js';
import * as $interaction$DragRotate from 'ol/interaction/DragRotate.js';
import * as $interaction$DragRotateAndZoom from 'ol/interaction/DragRotateAndZoom.js';
import * as $interaction$DragZoom from 'ol/interaction/DragZoom.js';
import * as $interaction$Draw from 'ol/interaction/Draw.js';
import * as $interaction$defaults from 'ol/interaction/defaults.js';
import * as $interaction$Extent from 'ol/interaction/Extent.js';
import * as $interaction$Interaction from 'ol/interaction/Interaction.js';
import * as $interaction$KeyboardPan from 'ol/interaction/KeyboardPan.js';
import * as $interaction$KeyboardZoom from 'ol/interaction/KeyboardZoom.js';
import * as $interaction$Link from 'ol/interaction/Link.js';
import * as $interaction$Modify from 'ol/interaction/Modify.js';
import * as $interaction$MouseWheelZoom from 'ol/interaction/MouseWheelZoom.js';
import * as $interaction$PinchRotate from 'ol/interaction/PinchRotate.js';
import * as $interaction$PinchZoom from 'ol/interaction/PinchZoom.js';
import * as $interaction$Pointer from 'ol/interaction/Pointer.js';
import * as $interaction$Property from 'ol/interaction/Property.js';
import * as $interaction$Select from 'ol/interaction/Select.js';
import * as $interaction$Snap from 'ol/interaction/Snap.js';
import * as $interaction$Translate from 'ol/interaction/Translate.js';
import * as $interaction$tracing from 'ol/interaction/tracing.js';
import * as $interaction from 'ol/interaction.js';
import * as $Kinetic from 'ol/Kinetic.js';
import * as $layer$Base from 'ol/layer/Base.js';
import * as $layer$BaseImage from 'ol/layer/BaseImage.js';
import * as $layer$BaseTile from 'ol/layer/BaseTile.js';
import * as $layer$BaseVector from 'ol/layer/BaseVector.js';
import * as $layer$Flow from 'ol/layer/Flow.js';
import * as $layer$Graticule from 'ol/layer/Graticule.js';
import * as $layer$Group from 'ol/layer/Group.js';
import * as $layer$Heatmap from 'ol/layer/Heatmap.js';
import * as $layer$Image from 'ol/layer/Image.js';
import * as $layer$Layer from 'ol/layer/Layer.js';
import * as $layer$Property from 'ol/layer/Property.js';
import * as $layer$Tile from 'ol/layer/Tile.js';
import * as $layer$TileProperty from 'ol/layer/TileProperty.js';
import * as $layer$Vector from 'ol/layer/Vector.js';
import * as $layer$VectorImage from 'ol/layer/VectorImage.js';
import * as $layer$VectorTile from 'ol/layer/VectorTile.js';
import * as $layer$WebGLPoints from 'ol/layer/WebGLPoints.js';
import * as $layer$WebGLTile from 'ol/layer/WebGLTile.js';
import * as $layer$WebGLVector from 'ol/layer/WebGLVector.js';
import * as $layer$WebGLVectorTile from 'ol/layer/WebGLVectorTile.js';
import * as $layer from 'ol/layer.js';
import * as $loadingstrategy from 'ol/loadingstrategy.js';
import * as $Map from 'ol/Map.js';
import * as $MapBrowserEvent from 'ol/MapBrowserEvent.js';
import * as $MapBrowserEventHandler from 'ol/MapBrowserEventHandler.js';
import * as $MapBrowserEventType from 'ol/MapBrowserEventType.js';
import * as $MapEvent from 'ol/MapEvent.js';
import * as $MapEventType from 'ol/MapEventType.js';
import * as $MapProperty from 'ol/MapProperty.js';
import * as $math from 'ol/math.js';
import * as $net from 'ol/net.js';
import * as $Object from 'ol/Object.js';
import * as $ObjectEventType from 'ol/ObjectEventType.js';
import * as $Observable from 'ol/Observable.js';
import * as $Overlay from 'ol/Overlay.js';
import * as $obj from 'ol/obj.js';
import * as $pixel from 'ol/pixel.js';
import * as $pointer$EventType from 'ol/pointer/EventType.js';
import * as $proj$epsg3857 from 'ol/proj/epsg3857.js';
import * as $proj$epsg4326 from 'ol/proj/epsg4326.js';
import * as $proj$Projection from 'ol/proj/Projection.js';
import * as $proj$proj4 from 'ol/proj/proj4.js';
import * as $proj$projections from 'ol/proj/projections.js';
import * as $proj$transforms from 'ol/proj/transforms.js';
import * as $proj$Units from 'ol/proj/Units.js';
import * as $proj$utm from 'ol/proj/utm.js';
import * as $proj from 'ol/proj.js';
import * as $render$Box from 'ol/render/Box.js';
import * as $render$canvas$Builder from 'ol/render/canvas/Builder.js';
import * as $render$canvas$BuilderGroup from 'ol/render/canvas/BuilderGroup.js';
import * as $render$canvas$Executor from 'ol/render/canvas/Executor.js';
import * as $render$canvas$ExecutorGroup from 'ol/render/canvas/ExecutorGroup.js';
import * as $render$canvas$hitdetect from 'ol/render/canvas/hitdetect.js';
import * as $render$canvas$ImageBuilder from 'ol/render/canvas/ImageBuilder.js';
import * as $render$canvas$Immediate from 'ol/render/canvas/Immediate.js';
import * as $render$canvas$Instruction from 'ol/render/canvas/Instruction.js';
import * as $render$canvas$LineStringBuilder from 'ol/render/canvas/LineStringBuilder.js';
import * as $render$canvas$PolygonBuilder from 'ol/render/canvas/PolygonBuilder.js';
import * as $render$canvas$style from 'ol/render/canvas/style.js';
import * as $render$canvas$TextBuilder from 'ol/render/canvas/TextBuilder.js';
import * as $render$canvas$ZIndexContext from 'ol/render/canvas/ZIndexContext.js';
import * as $render$canvas from 'ol/render/canvas.js';
import * as $render$Event from 'ol/render/Event.js';
import * as $render$EventType from 'ol/render/EventType.js';
import * as $render$Feature from 'ol/render/Feature.js';
import * as $render$VectorContext from 'ol/render/VectorContext.js';
import * as $render$webgl$bufferUtil from 'ol/render/webgl/bufferUtil.js';
import * as $render$webgl$compileUtil from 'ol/render/webgl/compileUtil.js';
import * as $render$webgl$constants from 'ol/render/webgl/constants.js';
import * as $render$webgl$encodeUtil from 'ol/render/webgl/encodeUtil.js';
import * as $render$webgl$MixedGeometryBatch from 'ol/render/webgl/MixedGeometryBatch.js';
import * as $render$webgl$renderinstructions from 'ol/render/webgl/renderinstructions.js';
import * as $render$webgl$ShaderBuilder from 'ol/render/webgl/ShaderBuilder.js';
import * as $render$webgl$style from 'ol/render/webgl/style.js';
import * as $render$webgl$VectorStyleRenderer from 'ol/render/webgl/VectorStyleRenderer.js';
import * as $render from 'ol/render.js';
import * as $renderer$Composite from 'ol/renderer/Composite.js';
import * as $renderer$canvas$ImageLayer from 'ol/renderer/canvas/ImageLayer.js';
import * as $renderer$canvas$Layer from 'ol/renderer/canvas/Layer.js';
import * as $renderer$canvas$TileLayer from 'ol/renderer/canvas/TileLayer.js';
import * as $renderer$canvas$VectorImageLayer from 'ol/renderer/canvas/VectorImageLayer.js';
import * as $renderer$canvas$VectorLayer from 'ol/renderer/canvas/VectorLayer.js';
import * as $renderer$canvas$VectorTileLayer from 'ol/renderer/canvas/VectorTileLayer.js';
import * as $renderer$Layer from 'ol/renderer/Layer.js';
import * as $renderer$Map from 'ol/renderer/Map.js';
import * as $renderer$vector from 'ol/renderer/vector.js';
import * as $renderer$webgl$FlowLayer from 'ol/renderer/webgl/FlowLayer.js';
import * as $renderer$webgl$Layer from 'ol/renderer/webgl/Layer.js';
import * as $renderer$webgl$PointsLayer from 'ol/renderer/webgl/PointsLayer.js';
import * as $renderer$webgl$TileLayer from 'ol/renderer/webgl/TileLayer.js';
import * as $renderer$webgl$TileLayerBase from 'ol/renderer/webgl/TileLayerBase.js';
import * as $renderer$webgl$VectorLayer from 'ol/renderer/webgl/VectorLayer.js';
import * as $renderer$webgl$VectorTileLayer from 'ol/renderer/webgl/VectorTileLayer.js';
import * as $renderer$webgl$worldUtil from 'ol/renderer/webgl/worldUtil.js';
import * as $reproj$common from 'ol/reproj/common.js';
import * as $reproj$DataTile from 'ol/reproj/DataTile.js';
import * as $reproj$glreproj from 'ol/reproj/glreproj.js';
import * as $reproj$Image from 'ol/reproj/Image.js';
import * as $reproj$Tile from 'ol/reproj/Tile.js';
import * as $reproj$Triangulation from 'ol/reproj/Triangulation.js';
import * as $reproj from 'ol/reproj.js';
import * as $resolution from 'ol/resolution.js';
import * as $resolutionconstraint from 'ol/resolutionconstraint.js';
import * as $rotationconstraint from 'ol/rotationconstraint.js';
import * as $size from 'ol/size.js';
import * as $source$arcgisRest from 'ol/source/arcgisRest.js';
import * as $source$BingMaps from 'ol/source/BingMaps.js';
import * as $source$CartoDB from 'ol/source/CartoDB.js';
import * as $source$Cluster from 'ol/source/Cluster.js';
import * as $source$common from 'ol/source/common.js';
import * as $source$DataTile from 'ol/source/DataTile.js';
import * as $source$GeoTIFF from 'ol/source/GeoTIFF.js';
import * as $source$GeoZarr from 'ol/source/GeoZarr.js';
import * as $source$Google from 'ol/source/Google.js';
import * as $source$IIIF from 'ol/source/IIIF.js';
import * as $source$Image from 'ol/source/Image.js';
import * as $source$ImageArcGISRest from 'ol/source/ImageArcGISRest.js';
import * as $source$ImageCanvas from 'ol/source/ImageCanvas.js';
import * as $source$ImageMapGuide from 'ol/source/ImageMapGuide.js';
import * as $source$ImageStatic from 'ol/source/ImageStatic.js';
import * as $source$ImageTile from 'ol/source/ImageTile.js';
import * as $source$ImageWMS from 'ol/source/ImageWMS.js';
import * as $source$mapguide from 'ol/source/mapguide.js';
import * as $source$mapserver from 'ol/source/mapserver.js';
import * as $source$OGCMap from 'ol/source/OGCMap.js';
import * as $source$OGCMapTile from 'ol/source/OGCMapTile.js';
import * as $source$OGCVectorTile from 'ol/source/OGCVectorTile.js';
import * as $source$OSM from 'ol/source/OSM.js';
import * as $source$ogcMapUtil from 'ol/source/ogcMapUtil.js';
import * as $source$ogcTileUtil from 'ol/source/ogcTileUtil.js';
import * as $source$Raster from 'ol/source/Raster.js';
import * as $source$SentinelHub from 'ol/source/SentinelHub.js';
import * as $source$Source from 'ol/source/Source.js';
import * as $source$StadiaMaps from 'ol/source/StadiaMaps.js';
import * as $source$static from 'ol/source/static.js';
import * as $source$Tile from 'ol/source/Tile.js';
import * as $source$TileArcGISRest from 'ol/source/TileArcGISRest.js';
import * as $source$TileDebug from 'ol/source/TileDebug.js';
import * as $source$TileEventType from 'ol/source/TileEventType.js';
import * as $source$TileImage from 'ol/source/TileImage.js';
import * as $source$TileJSON from 'ol/source/TileJSON.js';
import * as $source$TileWMS from 'ol/source/TileWMS.js';
import * as $source$UrlTile from 'ol/source/UrlTile.js';
import * as $source$UTFGrid from 'ol/source/UTFGrid.js';
import * as $source$Vector from 'ol/source/Vector.js';
import * as $source$VectorEventType from 'ol/source/VectorEventType.js';
import * as $source$VectorTile from 'ol/source/VectorTile.js';
import * as $source$WMTS from 'ol/source/WMTS.js';
import * as $source$wms from 'ol/source/wms.js';
import * as $source$XYZ from 'ol/source/XYZ.js';
import * as $source$Zoomify from 'ol/source/Zoomify.js';
import * as $source from 'ol/source.js';
import * as $sphere from 'ol/sphere.js';
import * as $string from 'ol/string.js';
import * as $structs$LRUCache from 'ol/structs/LRUCache.js';
import * as $structs$PriorityQueue from 'ol/structs/PriorityQueue.js';
import * as $structs$RBush from 'ol/structs/RBush.js';
import * as $style$Circle from 'ol/style/Circle.js';
import * as $style$Fill from 'ol/style/Fill.js';
import * as $style$flat from 'ol/style/flat.js';
import * as $style$Icon from 'ol/style/Icon.js';
import * as $style$IconImage from 'ol/style/IconImage.js';
import * as $style$IconImageCache from 'ol/style/IconImageCache.js';
import * as $style$Image from 'ol/style/Image.js';
import * as $style$RegularShape from 'ol/style/RegularShape.js';
import * as $style$Stroke from 'ol/style/Stroke.js';
import * as $style$Style from 'ol/style/Style.js';
import * as $style$Text from 'ol/style/Text.js';
import * as $style from 'ol/style.js';
import * as $Tile from 'ol/Tile.js';
import * as $TileQueue from 'ol/TileQueue.js';
import * as $TileRange from 'ol/TileRange.js';
import * as $TileState from 'ol/TileState.js';
import * as $tilecoord from 'ol/tilecoord.js';
import * as $tilegrid$common from 'ol/tilegrid/common.js';
import * as $tilegrid$TileGrid from 'ol/tilegrid/TileGrid.js';
import * as $tilegrid$WMTS from 'ol/tilegrid/WMTS.js';
import * as $tilegrid from 'ol/tilegrid.js';
import * as $tileurlfunction from 'ol/tileurlfunction.js';
import * as $transform from 'ol/transform.js';
import * as $uri from 'ol/uri.js';
import * as $util from 'ol/util.js';
import * as $VectorRenderTile from 'ol/VectorRenderTile.js';
import * as $VectorTile from 'ol/VectorTile.js';
import * as $View from 'ol/View.js';
import * as $ViewHint from 'ol/ViewHint.js';
import * as $ViewProperty from 'ol/ViewProperty.js';
import * as $vec$mat4 from 'ol/vec/mat4.js';
import * as $webgl$BaseTileRepresentation from 'ol/webgl/BaseTileRepresentation.js';
import * as $webgl$Buffer from 'ol/webgl/Buffer.js';
import * as $webgl$Canvas from 'ol/webgl/Canvas.js';
import * as $webgl$ContextEventType from 'ol/webgl/ContextEventType.js';
import * as $webgl$Helper from 'ol/webgl/Helper.js';
import * as $webgl$PaletteTexture from 'ol/webgl/PaletteTexture.js';
import * as $webgl$PostProcessingPass from 'ol/webgl/PostProcessingPass.js';
import * as $webgl$RenderTarget from 'ol/webgl/RenderTarget.js';
import * as $webgl$TileGeometry from 'ol/webgl/TileGeometry.js';
import * as $webgl$TileTexture from 'ol/webgl/TileTexture.js';
import * as $webgl from 'ol/webgl.js';
import * as $xml from 'ol/xml.js';
import olNamespace from './utils/olNamespace.mjs';

export default olNamespace({
  Collection: $Collection,
  CollectionEventType: $CollectionEventType,
  DataTile: $DataTile,
  Disposable: $Disposable,
  Feature: $Feature,
  Geolocation: $Geolocation,
  Image: $Image,
  ImageCanvas: $ImageCanvas,
  ImageState: $ImageState,
  ImageTile: $ImageTile,
  Kinetic: $Kinetic,
  Map: $Map,
  MapBrowserEvent: $MapBrowserEvent,
  MapBrowserEventHandler: $MapBrowserEventHandler,
  MapBrowserEventType: $MapBrowserEventType,
  MapEvent: $MapEvent,
  MapEventType: $MapEventType,
  MapProperty: $MapProperty,
  Object: $Object,
  ObjectEventType: $ObjectEventType,
  Observable: $Observable,
  Overlay: $Overlay,
  Tile: $Tile,
  TileQueue: $TileQueue,
  TileRange: $TileRange,
  TileState: $TileState,
  VectorRenderTile: $VectorRenderTile,
  VectorTile: $VectorTile,
  View: $View,
  ViewHint: $ViewHint,
  ViewProperty: $ViewProperty,
  array: $array,
  asserts: $asserts,
  centerconstraint: $centerconstraint,
  color: $color,
  colorlike: $colorlike,
  console: $console,
  control: $control,
  'control/Attribution': $control$Attribution,
  'control/Control': $control$Control,
  'control/FullScreen': $control$FullScreen,
  'control/MousePosition': $control$MousePosition,
  'control/OverviewMap': $control$OverviewMap,
  'control/Rotate': $control$Rotate,
  'control/ScaleLine': $control$ScaleLine,
  'control/Zoom': $control$Zoom,
  'control/ZoomSlider': $control$ZoomSlider,
  'control/ZoomToExtent': $control$ZoomToExtent,
  'control/defaults': $control$defaults,
  coordinate: $coordinate,
  css: $css,
  dom: $dom,
  easing: $easing,
  events: $events,
  'events/Event': $events$Event,
  'events/EventType': $events$EventType,
  'events/Key': $events$Key,
  'events/SnapEvent': $events$SnapEvent,
  'events/Target': $events$Target,
  'events/condition': $events$condition,
  'expr/cpu': $expr$cpu,
  'expr/expression': $expr$expression,
  'expr/gpu': $expr$gpu,
  extent: $extent,
  'extent/Relationship': $extent$Relationship,
  featureloader: $featureloader,
  format: $format,
  'format/EsriJSON': $format$EsriJSON,
  'format/Feature': $format$Feature,
  'format/GML': $format$GML,
  'format/GML2': $format$GML2,
  'format/GML3': $format$GML3,
  'format/GML32': $format$GML32,
  'format/GMLBase': $format$GMLBase,
  'format/GPX': $format$GPX,
  'format/GeoJSON': $format$GeoJSON,
  'format/IGC': $format$IGC,
  'format/IIIFInfo': $format$IIIFInfo,
  'format/JSONFeature': $format$JSONFeature,
  'format/KML': $format$KML,
  'format/MVT': $format$MVT,
  'format/OSMXML': $format$OSMXML,
  'format/OWS': $format$OWS,
  'format/Polyline': $format$Polyline,
  'format/TextFeature': $format$TextFeature,
  'format/TopoJSON': $format$TopoJSON,
  'format/WFS': $format$WFS,
  'format/WKB': $format$WKB,
  'format/WKT': $format$WKT,
  'format/WMSCapabilities': $format$WMSCapabilities,
  'format/WMSGetFeatureInfo': $format$WMSGetFeatureInfo,
  'format/WMTSCapabilities': $format$WMTSCapabilities,
  'format/XML': $format$XML,
  'format/XMLFeature': $format$XMLFeature,
  'format/filter': $format$filter,
  'format/filter/And': $format$filter$And,
  'format/filter/Bbox': $format$filter$Bbox,
  'format/filter/Comparison': $format$filter$Comparison,
  'format/filter/ComparisonBinary': $format$filter$ComparisonBinary,
  'format/filter/Contains': $format$filter$Contains,
  'format/filter/DWithin': $format$filter$DWithin,
  'format/filter/Disjoint': $format$filter$Disjoint,
  'format/filter/During': $format$filter$During,
  'format/filter/EqualTo': $format$filter$EqualTo,
  'format/filter/Filter': $format$filter$Filter,
  'format/filter/GreaterThan': $format$filter$GreaterThan,
  'format/filter/GreaterThanOrEqualTo': $format$filter$GreaterThanOrEqualTo,
  'format/filter/Intersects': $format$filter$Intersects,
  'format/filter/IsBetween': $format$filter$IsBetween,
  'format/filter/IsLike': $format$filter$IsLike,
  'format/filter/IsNull': $format$filter$IsNull,
  'format/filter/LessThan': $format$filter$LessThan,
  'format/filter/LessThanOrEqualTo': $format$filter$LessThanOrEqualTo,
  'format/filter/LogicalNary': $format$filter$LogicalNary,
  'format/filter/Not': $format$filter$Not,
  'format/filter/NotEqualTo': $format$filter$NotEqualTo,
  'format/filter/Or': $format$filter$Or,
  'format/filter/ResourceId': $format$filter$ResourceId,
  'format/filter/Spatial': $format$filter$Spatial,
  'format/filter/Within': $format$filter$Within,
  'format/xlink': $format$xlink,
  'format/xsd': $format$xsd,
  functions: $functions,
  geom: $geom,
  'geom/Circle': $geom$Circle,
  'geom/Geometry': $geom$Geometry,
  'geom/GeometryCollection': $geom$GeometryCollection,
  'geom/LineString': $geom$LineString,
  'geom/LinearRing': $geom$LinearRing,
  'geom/MultiLineString': $geom$MultiLineString,
  'geom/MultiPoint': $geom$MultiPoint,
  'geom/MultiPolygon': $geom$MultiPolygon,
  'geom/Point': $geom$Point,
  'geom/Polygon': $geom$Polygon,
  'geom/SimpleGeometry': $geom$SimpleGeometry,
  'geom/flat/area': $geom$flat$area,
  'geom/flat/center': $geom$flat$center,
  'geom/flat/closest': $geom$flat$closest,
  'geom/flat/contains': $geom$flat$contains,
  'geom/flat/deflate': $geom$flat$deflate,
  'geom/flat/flip': $geom$flat$flip,
  'geom/flat/geodesic': $geom$flat$geodesic,
  'geom/flat/inflate': $geom$flat$inflate,
  'geom/flat/interiorpoint': $geom$flat$interiorpoint,
  'geom/flat/interpolate': $geom$flat$interpolate,
  'geom/flat/intersectsextent': $geom$flat$intersectsextent,
  'geom/flat/length': $geom$flat$length,
  'geom/flat/linechunk': $geom$flat$linechunk,
  'geom/flat/lineoffset': $geom$flat$lineoffset,
  'geom/flat/orient': $geom$flat$orient,
  'geom/flat/reverse': $geom$flat$reverse,
  'geom/flat/segments': $geom$flat$segments,
  'geom/flat/simplify': $geom$flat$simplify,
  'geom/flat/straightchunk': $geom$flat$straightchunk,
  'geom/flat/textpath': $geom$flat$textpath,
  'geom/flat/topology': $geom$flat$topology,
  'geom/flat/transform': $geom$flat$transform,
  has: $has,
  interaction: $interaction,
  'interaction/DblClickDragZoom': $interaction$DblClickDragZoom,
  'interaction/DoubleClickZoom': $interaction$DoubleClickZoom,
  'interaction/DragAndDrop': $interaction$DragAndDrop,
  'interaction/DragBox': $interaction$DragBox,
  'interaction/DragPan': $interaction$DragPan,
  'interaction/DragRotate': $interaction$DragRotate,
  'interaction/DragRotateAndZoom': $interaction$DragRotateAndZoom,
  'interaction/DragZoom': $interaction$DragZoom,
  'interaction/Draw': $interaction$Draw,
  'interaction/Extent': $interaction$Extent,
  'interaction/Interaction': $interaction$Interaction,
  'interaction/KeyboardPan': $interaction$KeyboardPan,
  'interaction/KeyboardZoom': $interaction$KeyboardZoom,
  'interaction/Link': $interaction$Link,
  'interaction/Modify': $interaction$Modify,
  'interaction/MouseWheelZoom': $interaction$MouseWheelZoom,
  'interaction/PinchRotate': $interaction$PinchRotate,
  'interaction/PinchZoom': $interaction$PinchZoom,
  'interaction/Pointer': $interaction$Pointer,
  'interaction/Property': $interaction$Property,
  'interaction/Select': $interaction$Select,
  'interaction/Snap': $interaction$Snap,
  'interaction/Translate': $interaction$Translate,
  'interaction/defaults': $interaction$defaults,
  'interaction/tracing': $interaction$tracing,
  layer: $layer,
  'layer/Base': $layer$Base,
  'layer/BaseImage': $layer$BaseImage,
  'layer/BaseTile': $layer$BaseTile,
  'layer/BaseVector': $layer$BaseVector,
  'layer/Flow': $layer$Flow,
  'layer/Graticule': $layer$Graticule,
  'layer/Group': $layer$Group,
  'layer/Heatmap': $layer$Heatmap,
  'layer/Image': $layer$Image,
  'layer/Layer': $layer$Layer,
  'layer/Property': $layer$Property,
  'layer/Tile': $layer$Tile,
  'layer/TileProperty': $layer$TileProperty,
  'layer/Vector': $layer$Vector,
  'layer/VectorImage': $layer$VectorImage,
  'layer/VectorTile': $layer$VectorTile,
  'layer/WebGLPoints': $layer$WebGLPoints,
  'layer/WebGLTile': $layer$WebGLTile,
  'layer/WebGLVector': $layer$WebGLVector,
  'layer/WebGLVectorTile': $layer$WebGLVectorTile,
  loadingstrategy: $loadingstrategy,
  math: $math,
  net: $net,
  obj: $obj,
  pixel: $pixel,
  'pointer/EventType': $pointer$EventType,
  proj: $proj,
  'proj/Projection': $proj$Projection,
  'proj/Units': $proj$Units,
  'proj/epsg3857': $proj$epsg3857,
  'proj/epsg4326': $proj$epsg4326,
  'proj/proj4': $proj$proj4,
  'proj/projections': $proj$projections,
  'proj/transforms': $proj$transforms,
  'proj/utm': $proj$utm,
  render: $render,
  'render/Box': $render$Box,
  'render/Event': $render$Event,
  'render/EventType': $render$EventType,
  'render/Feature': $render$Feature,
  'render/VectorContext': $render$VectorContext,
  'render/canvas': $render$canvas,
  'render/canvas/Builder': $render$canvas$Builder,
  'render/canvas/BuilderGroup': $render$canvas$BuilderGroup,
  'render/canvas/Executor': $render$canvas$Executor,
  'render/canvas/ExecutorGroup': $render$canvas$ExecutorGroup,
  'render/canvas/ImageBuilder': $render$canvas$ImageBuilder,
  'render/canvas/Immediate': $render$canvas$Immediate,
  'render/canvas/Instruction': $render$canvas$Instruction,
  'render/canvas/LineStringBuilder': $render$canvas$LineStringBuilder,
  'render/canvas/PolygonBuilder': $render$canvas$PolygonBuilder,
  'render/canvas/TextBuilder': $render$canvas$TextBuilder,
  'render/canvas/ZIndexContext': $render$canvas$ZIndexContext,
  'render/canvas/hitdetect': $render$canvas$hitdetect,
  'render/canvas/style': $render$canvas$style,
  'render/webgl/MixedGeometryBatch': $render$webgl$MixedGeometryBatch,
  'render/webgl/ShaderBuilder': $render$webgl$ShaderBuilder,
  'render/webgl/VectorStyleRenderer': $render$webgl$VectorStyleRenderer,
  'render/webgl/bufferUtil': $render$webgl$bufferUtil,
  'render/webgl/compileUtil': $render$webgl$compileUtil,
  'render/webgl/constants': $render$webgl$constants,
  'render/webgl/encodeUtil': $render$webgl$encodeUtil,
  'render/webgl/renderinstructions': $render$webgl$renderinstructions,
  'render/webgl/style': $render$webgl$style,
  'renderer/Composite': $renderer$Composite,
  'renderer/Layer': $renderer$Layer,
  'renderer/Map': $renderer$Map,
  'renderer/canvas/ImageLayer': $renderer$canvas$ImageLayer,
  'renderer/canvas/Layer': $renderer$canvas$Layer,
  'renderer/canvas/TileLayer': $renderer$canvas$TileLayer,
  'renderer/canvas/VectorImageLayer': $renderer$canvas$VectorImageLayer,
  'renderer/canvas/VectorLayer': $renderer$canvas$VectorLayer,
  'renderer/canvas/VectorTileLayer': $renderer$canvas$VectorTileLayer,
  'renderer/vector': $renderer$vector,
  'renderer/webgl/FlowLayer': $renderer$webgl$FlowLayer,
  'renderer/webgl/Layer': $renderer$webgl$Layer,
  'renderer/webgl/PointsLayer': $renderer$webgl$PointsLayer,
  'renderer/webgl/TileLayer': $renderer$webgl$TileLayer,
  'renderer/webgl/TileLayerBase': $renderer$webgl$TileLayerBase,
  'renderer/webgl/VectorLayer': $renderer$webgl$VectorLayer,
  'renderer/webgl/VectorTileLayer': $renderer$webgl$VectorTileLayer,
  'renderer/webgl/worldUtil': $renderer$webgl$worldUtil,
  reproj: $reproj,
  'reproj/DataTile': $reproj$DataTile,
  'reproj/Image': $reproj$Image,
  'reproj/Tile': $reproj$Tile,
  'reproj/Triangulation': $reproj$Triangulation,
  'reproj/common': $reproj$common,
  'reproj/glreproj': $reproj$glreproj,
  resolution: $resolution,
  resolutionconstraint: $resolutionconstraint,
  rotationconstraint: $rotationconstraint,
  size: $size,
  source: $source,
  'source/BingMaps': $source$BingMaps,
  'source/CartoDB': $source$CartoDB,
  'source/Cluster': $source$Cluster,
  'source/DataTile': $source$DataTile,
  'source/GeoTIFF': $source$GeoTIFF,
  'source/GeoZarr': $source$GeoZarr,
  'source/Google': $source$Google,
  'source/IIIF': $source$IIIF,
  'source/Image': $source$Image,
  'source/ImageArcGISRest': $source$ImageArcGISRest,
  'source/ImageCanvas': $source$ImageCanvas,
  'source/ImageMapGuide': $source$ImageMapGuide,
  'source/ImageStatic': $source$ImageStatic,
  'source/ImageTile': $source$ImageTile,
  'source/ImageWMS': $source$ImageWMS,
  'source/OGCMap': $source$OGCMap,
  'source/OGCMapTile': $source$OGCMapTile,
  'source/OGCVectorTile': $source$OGCVectorTile,
  'source/OSM': $source$OSM,
  'source/Raster': $source$Raster,
  'source/SentinelHub': $source$SentinelHub,
  'source/Source': $source$Source,
  'source/StadiaMaps': $source$StadiaMaps,
  'source/Tile': $source$Tile,
  'source/TileArcGISRest': $source$TileArcGISRest,
  'source/TileDebug': $source$TileDebug,
  'source/TileEventType': $source$TileEventType,
  'source/TileImage': $source$TileImage,
  'source/TileJSON': $source$TileJSON,
  'source/TileWMS': $source$TileWMS,
  'source/UTFGrid': $source$UTFGrid,
  'source/UrlTile': $source$UrlTile,
  'source/Vector': $source$Vector,
  'source/VectorEventType': $source$VectorEventType,
  'source/VectorTile': $source$VectorTile,
  'source/WMTS': $source$WMTS,
  'source/XYZ': $source$XYZ,
  'source/Zoomify': $source$Zoomify,
  'source/arcgisRest': $source$arcgisRest,
  'source/common': $source$common,
  'source/mapguide': $source$mapguide,
  'source/mapserver': $source$mapserver,
  'source/ogcMapUtil': $source$ogcMapUtil,
  'source/ogcTileUtil': $source$ogcTileUtil,
  'source/static': $source$static,
  'source/wms': $source$wms,
  sphere: $sphere,
  string: $string,
  'structs/LRUCache': $structs$LRUCache,
  'structs/PriorityQueue': $structs$PriorityQueue,
  'structs/RBush': $structs$RBush,
  style: $style,
  'style/Circle': $style$Circle,
  'style/Fill': $style$Fill,
  'style/Icon': $style$Icon,
  'style/IconImage': $style$IconImage,
  'style/IconImageCache': $style$IconImageCache,
  'style/Image': $style$Image,
  'style/RegularShape': $style$RegularShape,
  'style/Stroke': $style$Stroke,
  'style/Style': $style$Style,
  'style/Text': $style$Text,
  'style/flat': $style$flat,
  tilecoord: $tilecoord,
  tilegrid: $tilegrid,
  'tilegrid/TileGrid': $tilegrid$TileGrid,
  'tilegrid/WMTS': $tilegrid$WMTS,
  'tilegrid/common': $tilegrid$common,
  tileurlfunction: $tileurlfunction,
  transform: $transform,
  uri: $uri,
  util: $util,
  'vec/mat4': $vec$mat4,
  webgl: $webgl,
  'webgl/BaseTileRepresentation': $webgl$BaseTileRepresentation,
  'webgl/Buffer': $webgl$Buffer,
  'webgl/Canvas': $webgl$Canvas,
  'webgl/ContextEventType': $webgl$ContextEventType,
  'webgl/Helper': $webgl$Helper,
  'webgl/PaletteTexture': $webgl$PaletteTexture,
  'webgl/PostProcessingPass': $webgl$PostProcessingPass,
  'webgl/RenderTarget': $webgl$RenderTarget,
  'webgl/TileGeometry': $webgl$TileGeometry,
  'webgl/TileTexture': $webgl$TileTexture,
  xml: $xml,
});
