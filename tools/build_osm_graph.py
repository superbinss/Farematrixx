#!/usr/bin/env python3
"""Build a fully local FareMatrix road graph from OpenStreetMap source data.

INPUT: a downloaded .osm XML, Overpass .json export, or roads GeoJSON for Batangas and surroundings.
OUTPUT: roads.generated.js (loadable from file:// with no server).

No routes or fare prices are invented. This tool NEVER downloads anything.
Road geometry may be incomplete; check OSM license and latest edits.
"""
import argparse
import json
import re
import sys
from pathlib import Path
from xml.etree import ElementTree as ET

KEEP = {
    'motorway', 'motorway_link','trunk','trunk_link','primary','primary_link',
    'secondary','secondary_link','tertiary','tertiary_link',
    'unclassified','residential','living_street','road',
}
BOUND = (120.30,13.39,121.70,14.43) # lonmin,latmin,lonmax,latmax

def included(tags):
    t=tags.get('highway','')
    if t not in KEEP: return False
    if tags.get('access') in ('private','no') or tags.get('motor_vehicle') == 'no': return False
    if tags.get('area') == 'yes': return False
    return True

def one_way(tags):
    value=tags.get('oneway','').lower()
    if value in ('yes','1','true') or tags.get('junction')=='roundabout': return 1
    if value == '-1': return -1
    return 0

def parse_osm(path):
    nodes={};ways=[]
    for event,elem in ET.iterparse(str(path),events=('end',)):
        if elem.tag=='node':
            try:
                lon,lat=float(elem.attrib['lon']),float(elem.attrib['lat'])
                if BOUND[0]<=lon<=BOUND[2] and BOUND[1]<=lat<=BOUND[3]:nodes[int(elem.attrib['id'])]=[lon,lat]
            except (KeyError,ValueError):pass
        elif elem.tag=='way':
            tags={t.attrib.get('k'):t.attrib.get('v') for t in elem.findall('tag')}
            if included(tags):
                ids=[int(nd.attrib['ref']) for nd in elem.findall('nd') if 'ref' in nd.attrib]
                if len(ids)>=2: ways.append({'ids':ids,'kind':tags['highway'],'name':tags.get('name',''),'oneway':one_way(tags)})
            elem.clear()
    return nodes,ways

def parse_json(path):
    data=json.loads(path.read_text(encoding='utf-8'))
    nodes={};ways=[]
    for el in data.get('elements',[]):
        if el.get('type')=='node' and 'lat' in el and 'lon' in el:
            lon,lat=el['lon'],el['lat']
            if BOUND[0]<=lon<=BOUND[2] and BOUND[1]<=lat<=BOUND[3]:nodes[el['id']]=[lon,lat]
        if el.get('type')=='way' and included(el.get('tags',{})):
            tags=el['tags'];ids=el.get('nodes',[])
            if len(ids)>1: ways.append({'ids':ids,'kind':tags['highway'],'name':tags.get('name',''),'oneway':one_way(tags)})
    return nodes,ways

def parse_geojson(path):
    raw=json.loads(path.read_text(encoding='utf-8'))
    nodes={};ways=[];next_id=1;key_to_id={}
    for feature in raw.get('features',[]):
        if feature.get('type')!='Feature':continue
        props=feature.get('properties') or {}
        kind=props.get('highway') or props.get('fclass') or props.get('road_type') or props.get('type') or 'road'
        if isinstance(kind,list):kind=kind[0]
        tags={'highway':kind,'access':props.get('access'),'motor_vehicle':props.get('motor_vehicle')}
        if not included(tags):continue
        geom=feature.get('geometry') or {}
        typ=geom.get('type');coordinates=geom.get('coordinates') or []
        parts=[coordinates] if typ=='LineString' else coordinates if typ=='MultiLineString' else []
        for line in parts:
            ids=[]
            for point in line:
                if not isinstance(point,list) or len(point)<2:continue
                lon,lat=point[:2]
                if not(BOUND[0]<=lon<=BOUND[2] and BOUND[1]<=lat<=BOUND[3]):continue
                key=(round(lon,6),round(lat,6))
                if key not in key_to_id:
                    key_to_id[key]=next_id;nodes[next_id]=[lon,lat];next_id+=1
                ids.append(key_to_id[key])
            if len(ids)>1:ways.append({'ids':ids,'kind':kind,'name':props.get('name',''), 'oneway':one_way(props)})
    return nodes,ways

def make_output(nodes,ways):
    used=[];unique=set()
    valid=[]
    for w in ways:
        ids=[i for i in w['ids'] if i in nodes]
        if len(ids)<2:continue
        # Exclude tiny gap fragments due to bbox clipping
        for i in ids:
            if i not in unique:unique.add(i);used.append(i)
        valid.append((w,ids))
    node_idx={nid:i for i,nid in enumerate(used)}
    out_ways=[{'n':[node_idx[i] for i in ids], 'kind':w['kind'],'name':w['name'],'oneway':w['oneway']} for w,ids in valid]
    return {'source':'osm','nodes':[nodes[nid] for nid in used],'ways':out_ways}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('input',type=Path,help='Downloaded .osm XML, Overpass .json, or road .geojson')
    p.add_argument('--output',type=Path,default=Path(__file__).resolve().parents[1]/'roads.generated.js')
    args=p.parse_args()
    if not args.input.is_file():p.error('Source file not found.')
    print('Loading OSM data:',args.input)
    if args.input.suffix.lower()=='.osm': nodes,ways=parse_osm(args.input)
    elif args.input.suffix.lower()=='.json':nodes,ways=parse_json(args.input)
    elif args.input.suffix.lower()=='.geojson':nodes,ways=parse_geojson(args.input)
    else:p.error('Supported formats: .osm XML, Overpass .json, roads .geojson (not .pbf). Export PBF to OSM XML first.')
    out=make_output(nodes,ways)
    if not out['ways']:p.error('No accessible driving roads were found. Check file format and geographic region.')
    args.output.write_text('/* Roads: OpenStreetMap contributors, ODbL 1.0. Source: local OSM extract. */\nwindow.FM_REAL_ROADS = '+json.dumps(out,separators=(',',':'))+';\n',encoding='utf-8')
    print('Saved',args.output,'|',len(out['nodes']),'nodes |',len(out['ways']),'ways |',round(args.output.stat().st_size/1e6,1),'MB')
    print('Open index.html. Routes now follow imported OSM geometry offline. Still verify transport permissions and fares.')

if __name__=='__main__':main()
